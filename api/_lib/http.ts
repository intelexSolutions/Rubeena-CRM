// Error with an HTTP status attached, so endpoints can map it to a response.
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
