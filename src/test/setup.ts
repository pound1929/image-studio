import '@testing-library/jest-dom';
import 'fake-indexeddb/auto';

if (typeof globalThis.ImageData === 'undefined') {
  class PolyfillImageData {
    data: Uint8ClampedArray;
    width: number;
    height: number;
    colorSpace: PredefinedColorSpace = 'srgb';

    constructor(
      dataOrWidth: Uint8ClampedArray | number,
      widthOrHeight: number,
      height?: number
    ) {
      if (typeof dataOrWidth === 'number') {
        this.width = dataOrWidth;
        this.height = widthOrHeight;
        this.data = new Uint8ClampedArray(this.width * this.height * 4);
      } else {
        this.data = dataOrWidth;
        this.width = widthOrHeight;
        this.height = height ?? Math.floor(dataOrWidth.length / (widthOrHeight * 4));
      }
    }
  }
  (globalThis as unknown as { ImageData: typeof PolyfillImageData }).ImageData = PolyfillImageData;
}
