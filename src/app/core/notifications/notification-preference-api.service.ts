import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@environments/environment';
import { NotificationPreference } from './notification-preference.model';

/** The signed-in user's own sound and popup choices (backend NotificationsController, preferences/me). */
@Injectable({ providedIn: 'root' })
export class NotificationPreferenceApiService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/notifications/preferences/me`;

  getMine(): Observable<NotificationPreference> {
    return this.http.get<NotificationPreference>(this.url);
  }

  updateMine(preference: NotificationPreference): Observable<NotificationPreference> {
    return this.http.put<NotificationPreference>(this.url, preference);
  }
}
