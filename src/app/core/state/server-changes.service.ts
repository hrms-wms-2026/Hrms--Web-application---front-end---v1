import { Injectable } from '@angular/core';

/**
 * Counts the changes this browser tab has sent to the server. Anything that keeps server data in memory notes the
 * counters when it asks for the data and drops the copy once they have moved on. Fed by serverChangesInterceptor.
 */
@Injectable({ providedIn: 'root' })
export class ServerChangesService {
  private dataCount = 0;
  private contextCount = 0;

  /** Moves whenever the user may have changed any server data. */
  get data(): number {
    return this.dataCount;
  }

  /** Moves when who is signed in, the active company or a dashboard layout may have changed. */
  get context(): number {
    return this.contextCount;
  }

  markData(): void {
    this.dataCount += 1;
  }

  markContext(): void {
    this.dataCount += 1;
    this.contextCount += 1;
  }
}
