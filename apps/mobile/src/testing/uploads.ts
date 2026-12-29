export class FakeUpload {
  static sent: FakeUpload[] = [];

  method = '';
  url = '';
  body: unknown;
  status = 0;
  timeout = 0;
  upload: { onprogress?: (event: { loaded: number; total: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  ontimeout?: () => void;

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  send(body: unknown) {
    this.body = body;
    FakeUpload.sent.push(this);
  }

  progress(fraction: number) {
    this.upload.onprogress?.({ loaded: fraction * 100, total: 100 });
  }

  succeed() {
    this.status = 200;
    this.onload?.();
  }

  reject(status: number) {
    this.status = status;
    this.onload?.();
  }

  drop() {
    this.onerror?.();
  }
}

export const fakeUploads = () => {
  FakeUpload.sent = [];
  Object.assign(globalThis, { XMLHttpRequest: FakeUpload });
  return FakeUpload.sent;
};
