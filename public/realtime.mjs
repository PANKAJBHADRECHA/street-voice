const handshakeTimeout = 25_000;
const reconnectTimeout = 8_000;

function withAbort(promise, signal) {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const cancel = () => reject(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
    promise.then(resolve, reject).then(() => signal.removeEventListener('abort', cancel));
  });
}

function waitForChannel(channel, signal) {
  if (channel.readyState === 'open') return Promise.resolve();
  return withAbort(new Promise(resolve => {
    channel.addEventListener('open', resolve, { once: true, signal });
  }), signal);
}

async function exchangeOffer(sdp, instructions, tools, signal) {
  const response = await fetch('/api/realtime/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sdp, instructions, tools }),
    signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || 'Street Voice could not start a live voice session.');
  }
  const answer = await response.text();
  if (!answer.startsWith('v=0')) throw new Error('The live voice service returned an invalid connection answer.');
  return answer;
}

export async function connectRealtime({ instructions, tools = [], receiveOnly = false, onEvent, onState, signal }) {
  signal?.throwIfAborted();
  if (!globalThis.RTCPeerConnection || (!receiveOnly && !navigator.mediaDevices?.getUserMedia)) {
    throw new Error('Use a browser that supports WebRTC audio and microphone access.');
  }

  const lifetime = new AbortController();
  const active = lifetime.signal;
  const peer = new RTCPeerConnection();
  const speaker = new Audio();
  speaker.autoplay = true;
  let microphone;
  let events;
  let deadline;
  let reconnect;
  let ready = false;
  let closed = false;

  function finish(state, detail) {
    if (closed) return;
    closed = true;
    lifetime.abort(new DOMException(detail || 'Live voice session closed.', 'AbortError'));
    signal?.removeEventListener('abort', close);
    clearTimeout(deadline);
    clearTimeout(reconnect);
    microphone?.getTracks().forEach(track => track.stop());
    events?.close();
    peer.close();
    speaker.pause();
    speaker.srcObject = null;
    onState?.(state, detail);
  }

  function close() {
    finish('closed');
  }

  function setMuted(muted) {
    microphone?.getAudioTracks().forEach(track => { track.enabled = !muted; });
  }

  signal?.addEventListener('abort', close, { once: true });
  onState?.('connecting');
  try {
    active.throwIfAborted();
    if (receiveOnly) {
      peer.addTransceiver('audio', { direction: 'recvonly' });
    } else {
      microphone = await withAbort(navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      }).then(stream => {
        if (active.aborted) stream.getTracks().forEach(track => track.stop());
        return stream;
      }), active);
      active.throwIfAborted();
      if (!microphone.getAudioTracks().length) throw new Error('No audio input is available.');
      setMuted(true);
      for (const track of microphone.getAudioTracks()) peer.addTrack(track, microphone);
    }

    peer.addEventListener('track', event => {
      speaker.srcObject = event.streams[0] || new MediaStream([event.track]);
      speaker.play().catch(error => {
        if (!active.aborted && error.name !== 'AbortError') {
          finish('error', 'Browser playback is blocked. Allow sound and start live voice again.');
        }
      });
    }, { signal: active });

    peer.addEventListener('connectionstatechange', () => {
      if (peer.connectionState === 'failed' || peer.connectionState === 'closed') {
        finish('error', 'The live voice connection ended. Tap to reconnect.');
      } else if (peer.connectionState === 'disconnected' && ready && !reconnect) {
        reconnect = setTimeout(() => finish('error', 'The live voice connection was lost. Tap to reconnect.'), reconnectTimeout);
        onState?.('disconnected', 'Reconnecting live voice…');
      } else if (peer.connectionState === 'connected' && reconnect) {
        clearTimeout(reconnect);
        reconnect = undefined;
        onState?.('connected');
      }
    }, { signal: active });

    events = peer.createDataChannel('oai-events');
    events.addEventListener('message', ({ data }) => {
      let event;
      try { event = JSON.parse(data); } catch { return; }
      if (typeof event?.type === 'string') onEvent?.(event);
    }, { signal: active });
    events.addEventListener('close', () => finish('error', 'The live voice session ended. Tap to reconnect.'), { signal: active });
    events.addEventListener('error', () => finish('error', 'The live voice session was interrupted. Tap to reconnect.'), { signal: active });

    deadline = setTimeout(() => finish('error', 'The live voice connection timed out. Tap to try again.'), handshakeTimeout);
    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    const sdp = await exchangeOffer(peer.localDescription.sdp, instructions, tools, active);
    await peer.setRemoteDescription({ type: 'answer', sdp });
    await waitForChannel(events, active);
    active.throwIfAborted();
    clearTimeout(deadline);
    ready = true;
    setMuted(false);
    onState?.('connected');

    return {
      send(event) {
        if (closed || events.readyState !== 'open') return false;
        try {
          events.send(JSON.stringify(event));
          return true;
        } catch {
          finish('error', 'The live voice connection was interrupted. Start it again to continue.');
          return false;
        }
      },
      close,
      setMuted,
    };
  } catch (error) {
    if (closed) throw active.reason;
    const message = error.name === 'NotAllowedError' ? 'Allow microphone access to use live voice.'
      : error.name === 'NotFoundError' ? 'No microphone is available. Connect an input device and try again.'
        : error.message || 'Could not connect live voice.';
    finish('error', message);
    throw new Error(message, { cause: error });
  }
}
