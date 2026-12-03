import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { getSingleHostTenant } from '../../core/auth/utils/single-host-tenant';

/**
 * URL for an `<img src>` or link. The browser loads it directly, so the tenant header interceptor
 * never runs; in single-host mode the tenant goes in `?tenant=` instead (the API accepts it on file GETs).
 */
export function buildFileUrl(fileId: string): string {
  const url = `${environment.apiUrl}/files/${fileId}`;
  const slug = getSingleHostTenant();
  return slug ? `${url}?tenant=${encodeURIComponent(slug)}` : url;
}

export interface UploadedFile {
  fileId: string;
  originalFileName: string;
  fileSizeBytes: number;
  contentType: string;
}

@Injectable({ providedIn: 'root' })
export class FileApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/files`;

  /** Pure helper - no request. Streams through our own API, never object storage directly. */
  getFileUrl(fileId: string): string {
    return buildFileUrl(fileId);
  }

  upload(file: File, purpose: string): Observable<UploadedFile> {
    const formData = new FormData();
    formData.append('purpose', purpose);
    formData.append('file', file);
    return this.http.post<UploadedFile>(this.base, formData);
  }

  /** Fetches the file through HttpClient (so auth interceptors apply) for download/preview. */
  download(fileId: string): Observable<Blob> {
    return this.http.get(`${this.base}/${fileId}`, { responseType: 'blob' });
  }

  delete(fileId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${fileId}`);
  }
}
