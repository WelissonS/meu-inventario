// Synthetic 3x2 RGB source patterns encoded using Pillow, verified and fully decoded independently.
// No personal images. Hashes refer to exact encoded bytes; JPEG/WebP are lossy.
export const PHOTO_SAMPLES=Object.freeze({
  "png": {
    "base64": "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAHElEQVR4nGNgaHA4IccVkHKC4f///wwMDBpRFQBHBgckjWATMAAAAABJRU5ErkJggg==",
    "bytes": 85,
    "sha256": "0401d5f70126e90d57ed270c4d5b154a1449159933a2fb9ab385db4ffecdf2ce"
  },
  "jpeg": {
    "base64": "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAMDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDmtVZofEGswxExxR6ndoiKcKqidwAB2AAAAooor3MP/Cj6L8jzqvxv1P/Z",
    "bytes": 666,
    "sha256": "c94971566adf4a6fe8b7ae2855e19f0cc47ad63bea38f9e682896c51db16f1e3"
  },
  "gif": {
    "base64": "R0lGODdhAwACAIIAAP///wCAQFBkyChaeMgeCgAAAAAAAAAAACwAAAAAAwACAAAICQADEBAAoMCAgAA7",
    "bytes": 60,
    "sha256": "6dc6413616f5138d9166a8e5e62e9f75e4ec7a0902a9b344186fc6c189efe8e7"
  },
  "webp": {
    "base64": "UklGRlwAAABXRUJQVlA4IFAAAABwAgCdASoDAAIAAUAmJagCdLoAyQDJAAWbMzIAAP7m/k6L8X/Jt//BrsNisubCH8v7VSc4aZ/a9Fo/8m/yivO/lP/Jv3ifd70Vdgfsqv4AAA==",
    "bytes": 100,
    "sha256": "e2fd2bd8cdf7aba7aba1d816bc5c86aa0fd1a4a3bfeb86b856f19183912106cf"
  }
});
export const sampleBytes=type=>Uint8Array.from(atob(PHOTO_SAMPLES[type].base64),c=>c.charCodeAt(0));
export const sampleUrl=type=>'data:image/'+type+';base64,'+PHOTO_SAMPLES[type].base64;
