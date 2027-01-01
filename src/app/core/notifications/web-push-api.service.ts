import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@environments/environment';

export interface WebPushSubscriptionRequest {
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
}

/** This browser's registration for popups while the app is closed (backend NotificationsController, web-push/*). */
@Injectable({ providedIn: 'root' })
export class WebPushApiService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/notifications/web-push`;

  /** `publicKey` is null when the server does not send Web Push. */
  getPublicKey(): Observable<{ readonly publicKey: string | null }> {
    return this.http.get<{ readonly publicKey: string | null }>(`${this.url}/public-key`);
  }

  save(subscription: WebPushSubscriptionRequest): Observable<void> {
    return this.http.post<void>(`${this.url}/subscriptions`, subscription);
  }

  remove(endpoint: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/subscriptions`, { body: { endpoint } });
  }
}
