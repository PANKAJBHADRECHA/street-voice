import json
import sys

import numpy as np
import sherpa_onnx


def speaker_embedding(model_path, pcm):
    samples = np.frombuffer(pcm, dtype='<i2').astype(np.float32) / 32768
    frame_size = 320
    frame_count = len(samples) // frame_size
    if frame_count < 50:
        return None

    frames = samples[:frame_count * frame_size].reshape(-1, frame_size)
    energy = np.mean(np.square(frames), axis=1)
    speech = np.flatnonzero(energy > 0.00001)
    if len(speech) < 30:
        return None
    start = max(0, speech[0] - 5) * frame_size
    end = min(frame_count, speech[-1] + 6) * frame_size

    config = sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=model_path, num_threads=2)
    extractor = sherpa_onnx.SpeakerEmbeddingExtractor(config)
    stream = extractor.create_stream()
    stream.accept_waveform(sample_rate=16000, waveform=samples[start:end])
    stream.input_finished()
    if not extractor.is_ready(stream):
        return None
    vector = np.asarray(extractor.compute(stream))
    norm = np.linalg.norm(vector)
    return (vector / norm).tolist() if np.isfinite(norm) and norm > 0 else None


if __name__ == '__main__':
    print(json.dumps(speaker_embedding(sys.argv[1], sys.stdin.buffer.read()), allow_nan=False))
