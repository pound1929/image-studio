import { detectDocumentAndTextRegions } from '../modules/document-detection';

interface DetectRequest {
  requestId: number;
  assetId: string;
  width: number;
  height: number;
  buffer: ArrayBuffer;
}

// Runs the edge-energy document scan off the main thread; the pixel buffer
// is transferred (not copied) so a fresh ImageData is rebuilt here.
self.onmessage = (e: MessageEvent<DetectRequest>) => {
  const { requestId, assetId, width, height, buffer } = e.data;
  const post = self as unknown as { postMessage: (msg: unknown) => void };
  try {
    const imageData = new ImageData(new Uint8ClampedArray(buffer), width, height);
    const result = detectDocumentAndTextRegions(imageData, assetId);
    post.postMessage({ requestId, assetId, result });
  } catch (err) {
    post.postMessage({
      requestId,
      assetId,
      error: err instanceof Error ? err.message : 'Detection failed',
    });
  }
};
