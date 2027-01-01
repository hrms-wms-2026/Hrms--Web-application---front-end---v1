import { Component, input } from '@angular/core';

export type IconName =
  | 'clipboard-list'
  | 'check-circle'
  | 'clock'
  | 'alert-triangle'
  | 'layers'
  | 'monitor'
  | 'users'
  | 'calendar-check'
  | 'calendar-clock'
  | 'building'
  | 'alert-circle'
  | 'plane'
  | 'folder'
  | 'bar-chart'
  | 'user-x'
  | 'activity'
  | 'pie-chart'
  | 'arrows-diff'
  | 'list-checks'
  | 'trending-up'
  | 'trending-down'
  | 'arrow-up-right'
  | 'calendar'
  | 'play'
  | 'upload'
  | 'download'
  | 'file-sheet'
  | 'columns'
  | 'check'
  | 'refresh'
  | 'edit'
  | 'hierarchy'
  | 'eye'
  | 'archive'
  | 'restore'
  | 'lock'
  | 'info'
  | 'search'
  | 'arrow-right'
  | 'chevron-left'
  | 'settings'
  | 'save'
  | 'plus'
  | 'x'
  | 'expand'
  | 'list';

/**
 * Hand-authored inline SVGs (no icon library dependency), mirroring app-nav-icon's pattern.
 * Purely decorative - aria-hidden, the caller's own text carries the accessible name.
 */
@Component({
  selector: 'app-icon',
  standalone: true,
  template: `
    <svg
      viewBox="0 0 24 24"
      [attr.width]="size()"
      [attr.height]="size()"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      @switch (name()) {
        @case ('clipboard-list') {
          <rect x="6" y="4" width="12" height="17" rx="2" />
          <path d="M9 4a1 1 0 0 1 1-2h4a1 1 0 0 1 1 2" />
          <path d="M9 11h6M9 15h6M9 7.5h2" />
        }
        @case ('check-circle') {
          <circle cx="12" cy="12" r="9" />
          <path d="m8.5 12.3 2.4 2.4 4.6-4.9" />
        }
        @case ('clock') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7.5V12l3 2" />
        }
        @case ('alert-triangle') {
          <path d="M12 3.5 2.5 20h19z" stroke-linejoin="round" />
          <path d="M12 9.5v4.5" />
          <path d="M12 17.2h.01" stroke-width="2.6" />
        }
        @case ('layers') {
          <path d="m12 3 8.5 4.9L12 12.8 3.5 7.9z" stroke-linejoin="round" />
          <path d="m3.5 12.4 8.5 4.9 8.5-4.9" />
          <path d="m3.5 17 8.5 4.9L20.5 17" />
        }
        @case ('monitor') {
          <rect x="3" y="4.5" width="18" height="12" rx="2" />
          <path d="M8.5 20.5h7M12 16.5v4" />
        }
        @case ('users') {
          <circle cx="9" cy="8" r="3" />
          <path d="M2.5 20c0-3.3 2.9-6 6.5-6s6.5 2.7 6.5 6" />
          <circle cx="17" cy="9" r="2.4" />
          <path d="M16 13.5c2.7.4 4.8 2.6 4.8 6" />
        }
        @case ('calendar-check') {
          <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
          <path d="M8 3v4M16 3v4M3.5 10h17" />
          <path d="m9 15 2 2 4-4" />
        }
        @case ('calendar-clock') {
          <path d="M20.5 11V7a2 2 0 0 0-2-2h-13a2 2 0 0 0-2 2v11.5a2 2 0 0 0 2 2H11" />
          <path d="M8 3v4M16 3v4M3.5 10h17" />
          <circle cx="17" cy="17" r="4" />
          <path d="M17 15.5V17l1 1" />
        }
        @case ('building') {
          <rect x="5" y="3" width="14" height="18" rx="1.5" />
          <path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3" />
        }
        @case ('alert-circle') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7.5v5" />
          <path d="M12 16.2h.01" stroke-width="2.6" />
        }
        @case ('plane') {
          <path d="M3 13.5 10 11 7 4.5l2-.8 6 6.3 4.3-1.6a1.6 1.6 0 0 1 1.1 3l-14 5.4-3.4-3.3z" />
          <path d="M3 21h18" />
        }
        @case ('folder') {
          <path
            d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"
          />
        }
        @case ('bar-chart') {
          <path d="M4 20h16" />
          <path d="M7 16v-4M12 16V7M17 16v-6" />
        }
        @case ('user-x') {
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20c0-3.3 2.9-6 6.5-6 1.4 0 2.7.4 3.8 1.1" />
          <path d="m16 14 5 5M21 14l-5 5" />
        }
        @case ('activity') {
          <path d="M3 12h4l3-7 4 14 3-7h4" />
        }
        @case ('pie-chart') {
          <path d="M20.5 15.5A9 9 0 1 1 8.5 3.7" />
          <path d="M21 12a9 9 0 0 0-9-9v9z" />
        }
        @case ('arrows-diff') {
          <path d="M4 8h14M14 4l4 4-4 4" />
          <path d="M20 16H6M10 12l-4 4 4 4" />
        }
        @case ('list-checks') {
          <path d="m3.5 6 1.5 1.5L8 4.5M3.5 12.5 5 14l3-3M3.5 19l1.5 1.5 3-3" />
          <path d="M12 6h8.5M12 12.5h8.5M12 19h8.5" />
        }
        @case ('trending-up') {
          <path d="m3 17 6-6 4 4 8-8" />
          <path d="M15 7h6v6" />
        }
        @case ('trending-down') {
          <path d="m3 7 6 6 4-4 8 8" />
          <path d="M15 17h6v-6" />
        }
        @case ('arrow-up-right') {
          <path d="M7 17 17 7M8 7h9v9" />
        }
        @case ('calendar') {
          <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        }
        @case ('play') {
          <path d="M7 4.5v15l12-7.5z" stroke-linejoin="round" />
        }
        @case ('upload') {
          <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" />
          <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        }
        @case ('download') {
          <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
          <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        }
        @case ('file-sheet') {
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5" />
          <path d="M8.5 12.5h7v5h-7zM12 12.5v5M8.5 15h7" />
        }
        @case ('columns') {
          <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
          <path d="M9.2 4.5v15M14.8 4.5v15" />
        }
        @case ('check') {
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        }
        @case ('refresh') {
          <path d="M20 11a8 8 0 0 0-14-4.5L4 8.5M4 4v4.5h4.5" />
          <path d="M4 13a8 8 0 0 0 14 4.5l2-2M20 20v-4.5h-4.5" />
        }
        @case ('edit') {
          <path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16z" />
          <path d="m13.5 6.5 4 4" />
        }
        @case ('hierarchy') {
          <rect x="9" y="3.5" width="6" height="5" rx="1" />
          <rect x="3" y="15.5" width="6" height="5" rx="1" />
          <rect x="15" y="15.5" width="6" height="5" rx="1" />
          <path d="M12 8.5V12M6 15.5V12h12v3.5" />
        }
        @case ('eye') {
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
          <circle cx="12" cy="12" r="2.8" />
        }
        @case ('archive') {
          <rect x="3" y="4" width="18" height="5" rx="1" />
          <path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
        }
        @case ('restore') {
          <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5M3.5 4v4.5H8" />
          <path d="M12 7.5V12l3 2" />
        }
        @case ('lock') {
          <rect x="5" y="10.5" width="14" height="10" rx="2" />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
        }
        @case ('info') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 7.8h.01" />
        }
        @case ('search') {
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-4-4" />
        }
        @case ('arrow-right') {
          <path d="M5 12h14M13 6l6 6-6 6" />
        }
        @case ('chevron-left') {
          <path d="m14.5 6-6 6 6 6" />
        }
        @case ('settings') {
          <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
          <circle cx="15" cy="7" r="2" />
          <circle cx="9" cy="17" r="2" />
        }
        @case ('save') {
          <path d="M5 4h11l3 3v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
          <path d="M8 4v5h7V4M8 20v-6h8v6" />
        }
        @case ('plus') {
          <path d="M12 5v14M5 12h14" />
        }
        @case ('x') {
          <path d="M6 6l12 12M18 6 6 18" />
        }
        @case ('expand') {
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        }
        @case ('list') {
          <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
        }
      }
    </svg>
  `,
  host: { class: 'inline-flex' },
})
export class IconComponent {
  readonly name = input.required<IconName>();
  /** Width and height in pixels. */
  readonly size = input(18);
}
