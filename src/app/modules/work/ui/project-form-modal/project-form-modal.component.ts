import {
  Component,
  OnInit,
  Signal,
  WritableSignal,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { take } from 'rxjs';
import { InputComponent } from '../../../../shared/ui/input/input.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { DateRangePickerComponent } from '../../../../shared/ui/date-range-picker/date-range-picker.component';
import { ProjectCategoryStore } from '../../state/project-category.store';
import { EmployeeDirectoryStore } from '../../state/employee-directory.store';
import {
  PersonPickerDialogComponent,
  PersonPickerOption,
  PersonSearch,
} from '../../../../shared/ui/person-picker-dialog/person-picker-dialog.component';
import { ProjectApiService } from '../../data-access/project-api.service';
import { ProjectMonitorApiService } from '../../data-access/project-monitor-api.service';
import { ProjectCapacityCheckDto } from '../../models/dto/monitor.dto';
import { validateProjectForm, ProjectFormFields } from '../../utils/project-form.validator';
import { CreateProjectPayload } from '../../models/project.model';
import { EntityIconComponent } from '../../../../shared/ui/entity-icon/entity-icon.component';
import { IconPickerComponent } from '../../../../shared/ui/icon-picker/icon-picker.component';
import { toSafeErrorMessage } from '../../../../core/services/error-handler.service';
import { StopClickPropagationDirective } from '../../../../shared/directives/stop-click-propagation.directive';
import { TEXT_LIMITS } from '../../../../shared/constants/text-limits';

const STEP_ITEMS = [
  { id: 1, label: 'Category', desc: 'Select category' },
  { id: 2, label: 'Members', desc: 'Assign team' },
  { id: 3, label: 'Details', desc: 'Basic info, dates & hours' },
  { id: 4, label: 'Preview', desc: 'Review & create' },
] as const;

@Component({
  selector: 'app-project-form-modal',
  host: { '[animate.leave]': "open() ? 'ui-popup-leave' : ''" },
  standalone: true,
  imports: [
    StopClickPropagationDirective,
    InputComponent,
    ButtonComponent,
    DateRangePickerComponent,
    PersonPickerDialogComponent,
    EntityIconComponent,
    IconPickerComponent,
  ],
  template: `
    @if (open()) {
      <div
        role="presentation"
        class="proj-modal-backdrop"
        animate.leave="ui-popup-leave"
        (click)="closed.emit()"
      >
        <div
          class="proj-modal ui-scroll-open"
          role="dialog"
          aria-modal="true"
          aria-labelledby="proj-modal-title"
          appStopClickPropagation
          (keydown.escape)="closed.emit()"
          tabindex="-1"
        >
          <!-- Header -->
          <div class="proj-modal-header ui-popup-header">
            <div class="proj-modal-header-top">
              <span class="ui-popup-icon" data-icon="folder" aria-hidden="true"></span>
              <div>
                <h2 id="proj-modal-title" class="proj-modal-title">Create New Project</h2>
                <p class="proj-modal-subtitle">Follow the steps below to set up your project.</p>
              </div>
              <button
                type="button"
                class="proj-modal-close-btn"
                (click)="closed.emit()"
                aria-label="Close dialog"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div class="proj-stepper-bar" role="tablist" aria-label="Project creation steps">
              @for (item of steps; track item.id; let i = $index) {
                <button
                  type="button"
                  class="proj-step-tab"
                  [class.proj-step-tab--active]="step() === item.id"
                  [class.proj-step-tab--completed]="step() > item.id"
                  (click)="navigateToStep(item.id)"
                  role="tab"
                  [attr.aria-selected]="step() === item.id"
                >
                  <span class="proj-step-num">
                    @if (step() > item.id) {
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="3"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    } @else {
                      {{ item.id }}
                    }
                  </span>
                  <span class="proj-step-title">{{ item.label }}</span>
                </button>
                @if (i < steps.length - 1) {
                  <div
                    class="proj-step-divider"
                    [class.proj-step-divider--completed]="step() > item.id"
                  ></div>
                }
              }
            </div>
          </div>

          <!-- Body -->
          <div class="proj-modal-body">
            @if (step() === 1) {
              <div data-testid="wizard-step-category" class="flex flex-col gap-3">
                <div>
                  <h3 class="text-sm font-semibold text-[var(--color-text-primary)]">
                    Choose a Project Category
                  </h3>
                  <p class="text-xs text-[var(--color-text-secondary)] mt-0.5">
                    Select the category that best describes this project.
                  </p>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  @for (category of categoryStore.categories(); track category.id) {
                    <button
                      type="button"
                      data-testid="category-pill"
                      [attr.data-category-id]="category.id"
                      class="proj-category-card"
                      [class.proj-category-card--active]="categoryId() === category.id"
                      (click)="categoryId.set(category.id)"
                    >
                      <span class="truncate text-left">{{ category.name }}</span>
                      @if (categoryId() === category.id) {
                        <svg
                          class="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fill-rule="evenodd"
                            d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                            clip-rule="evenodd"
                          />
                        </svg>
                      }
                    </button>
                  }
                  @if (addingCategory()) {
                    <div
                      data-testid="add-category-form"
                      class="proj-category-card proj-category-add-form"
                    >
                      <input
                        #newCategoryInput
                        type="text"
                        class="ui-input ui-input--sm"
                        placeholder="Category name"
                        maxlength="100"
                        [value]="newCategoryName()"
                        (input)="newCategoryName.set($any($event.target).value)"
                        (keydown.enter)="confirmAddCategory()"
                        (keydown.escape)="cancelAddCategory()"
                      />
                      <div class="proj-category-add-actions">
                        <button
                          type="button"
                          class="proj-category-add-btn proj-category-add-btn--confirm"
                          data-testid="confirm-add-category"
                          [disabled]="creatingCategory()"
                          (click)="confirmAddCategory()"
                          aria-label="Save category"
                        >
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="3"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          class="proj-category-add-btn proj-category-add-btn--cancel"
                          data-testid="cancel-add-category"
                          [disabled]="creatingCategory()"
                          (click)="cancelAddCategory()"
                          aria-label="Cancel"
                        >
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          >
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  } @else {
                    <button
                      type="button"
                      data-testid="add-category-button"
                      class="proj-category-card proj-category-card--add"
                      (click)="startAddCategory()"
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        class="shrink-0"
                      >
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                      <span class="truncate text-left">Add Category</span>
                    </button>
                  }
                </div>
                @if (addCategoryError()) {
                  <p
                    class="text-xs font-medium text-[var(--color-danger-text)] flex items-center gap-1"
                    role="alert"
                  >
                    <svg
                      class="h-3.5 w-3.5 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    {{ addCategoryError() }}
                  </p>
                }
                @if (errors()['categoryId']) {
                  <p
                    class="text-xs font-medium text-[var(--color-danger-text)] flex items-center gap-1"
                    role="alert"
                  >
                    <svg
                      class="h-3.5 w-3.5 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    {{ errors()['categoryId'] }}
                  </p>
                }
              </div>
            }

            @if (step() === 3) {
              <div data-testid="wizard-step-details" class="flex flex-col gap-3">
                <div>
                  <h3 class="text-sm font-semibold text-[var(--color-text-primary)]">
                    Project Information & Dates
                  </h3>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <span data-testid="name-field">
                    <app-input
                      label="Project Name *"
                      [value]="name()"
                      [error]="errors()['name']"
                      (valueChange)="name.set($event)"
                    />
                  </span>
                  <span data-testid="identifier-field">
                    <app-input
                      label="Key / Identifier *"
                      [value]="identifier()"
                      [error]="errors()['identifier']"
                      (valueChange)="identifier.set($event)"
                    />
                  </span>

                  <!-- Date Range Picker (Single input for start & target date) -->
                  <div
                    class="proj-date-range-field flex flex-col gap-1"
                    data-testid="date-range-field"
                  >
                    <span class="text-xs font-semibold text-[var(--color-text-secondary)]"
                      >Project Dates *</span
                    >
                    <app-date-range-picker
                      [from]="startDate()"
                      [to]="targetDate()"
                      placeholder="Select start and target date"
                      (rangeChange)="onDateRangeChange($event)"
                    />
                    @if (errors()['startDate'] || errors()['targetDate']) {
                      <p
                        class="text-xs font-medium text-[var(--color-danger-text)] flex items-center gap-1"
                        role="alert"
                      >
                        <svg
                          class="h-3.5 w-3.5 shrink-0"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                          />
                        </svg>
                        {{ errors()['startDate'] || errors()['targetDate'] }}
                      </p>
                    }
                  </div>

                  <!-- Test compatibility hidden inputs for start and target date -->
                  <span data-testid="start-date-field" class="hidden">
                    <input
                      type="text"
                      [value]="startDate()"
                      (input)="startDate.set($any($event.target).value)"
                    />
                  </span>
                  <span data-testid="target-date-field" class="hidden">
                    <input
                      type="text"
                      [value]="targetDate()"
                      (input)="targetDate.set($any($event.target).value)"
                    />
                  </span>

                  <div class="flex flex-col gap-1">
                    <span data-testid="allocated-hours-field">
                      <app-input
                        label="Allocated Hours"
                        type="number"
                        [value]="allocatedHoursDisplay()"
                        [error]="errors()['allocatedHours'] || overCapacityError()"
                        [hint]="capacityHint()"
                        (valueChange)="onAllocatedHoursChange($event)"
                      />
                    </span>
                    @if (capacity(); as cap) {
                      @if (allocatedHours() !== cap.maxAllocatedHours) {
                        <button
                          type="button"
                          data-testid="use-max-hours"
                          class="proj-media-link self-start"
                          (click)="useMaxHours()"
                        >
                          Use max ({{ cap.maxAllocatedHours }}h)
                        </button>
                      }
                    }
                  </div>
                </div>
                <span data-testid="description-field">
                  <app-input
                    label="Description"
                    [maxlength]="limits.projectDescription"
                    [value]="description()"
                    (valueChange)="description.set($event)"
                  />
                </span>
                <div class="grid grid-cols-2 gap-3">
                  <!-- One picture per project: picking an icon or emoji replaces the logo, and uploading a logo replaces the icon. -->
                  <div
                    data-testid="icon-field"
                    class="flex flex-col gap-1"
                    role="group"
                    aria-label="Project icon"
                  >
                    <span class="text-xs font-semibold text-[var(--color-text-secondary)]"
                      >Project Icon</span
                    >
                    <div class="proj-media-field">
                      @if (logoPreviewUrl(); as url) {
                        <img
                          data-testid="logo-preview"
                          class="proj-media-thumb"
                          [src]="url"
                          alt=""
                        />
                      } @else {
                        <app-entity-icon
                          data-testid="icon-preview"
                          class="shrink-0 [--entity-icon-size:1.75rem]"
                          [icon]="icon()"
                          [name]="name()"
                        />
                      }
                      <app-icon-picker
                        linkLabel="Icon or emoji"
                        [icon]="icon()"
                        [name]="name()"
                        [showColors]="false"
                        (iconChange)="onIconChange($event)"
                      />
                      <span data-testid="logo-field" class="inline-flex">
                        <input
                          id="project-logo-input"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          class="proj-media-input sr-only"
                          (change)="onLogoFileSelected($event)"
                        />
                        <label for="project-logo-input" class="proj-media-link">Upload logo</label>
                      </span>
                      @if (icon() || logoFile()) {
                        <button
                          type="button"
                          data-testid="remove-picture"
                          class="proj-media-remove"
                          (click)="removePicture()"
                        >
                          Remove
                        </button>
                      }
                    </div>
                  </div>
                  <div
                    data-testid="banner-field"
                    class="flex flex-col gap-1"
                    role="group"
                    aria-label="Project banner"
                  >
                    <span class="text-xs font-semibold text-[var(--color-text-secondary)]"
                      >Project Banner</span
                    >
                    <div class="proj-media-field">
                      @if (bannerPreviewUrl(); as url) {
                        <img
                          data-testid="banner-preview"
                          class="proj-media-thumb"
                          [src]="url"
                          alt=""
                        />
                      } @else {
                        <span class="proj-media-tile" aria-hidden="true">
                          <svg
                            class="h-3.5 w-3.5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke-width="2"
                              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                            />
                          </svg>
                        </span>
                      }
                      <span class="inline-flex">
                        <input
                          id="project-banner-input"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          class="proj-media-input sr-only"
                          (change)="onBannerFileSelected($event)"
                        />
                        <label for="project-banner-input" class="proj-media-link"
                          >Upload banner</label
                        >
                      </span>
                      @if (bannerFile()) {
                        <button
                          type="button"
                          data-testid="remove-banner"
                          class="proj-media-remove"
                          (click)="bannerFile.set(null)"
                        >
                          Remove
                        </button>
                      }
                    </div>
                  </div>
                </div>
              </div>
            }

            @if (step() === 2) {
              <div data-testid="wizard-step-members" class="flex flex-col gap-3">
                <div class="flex items-center justify-between">
                  <div>
                    <h3 class="text-sm font-semibold text-[var(--color-text-primary)]">
                      Assign Team Members
                    </h3>
                    <p class="text-xs text-[var(--color-text-secondary)] mt-0.5">
                      Add people who will participate in this project. Optional — you can skip and
                      add later.
                    </p>
                  </div>
                  <span data-testid="add-member-button">
                    <app-button variant="secondary" size="sm" (pressed)="pickerOpen.set(true)"
                      >+ Add member</app-button
                    >
                  </span>
                </div>
                <div class="flex flex-col gap-1.5">
                  @for (id of memberEmployeeIds(); track id) {
                    <div
                      data-testid="staged-member"
                      class="flex items-center justify-between rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs bg-[var(--color-surface)]"
                    >
                      <div class="flex items-center gap-2.5">
                        <div class="proj-member-avatar">
                          {{ (directory.get(id)?.name || id).substring(0, 2).toUpperCase() }}
                        </div>
                        <span class="font-medium text-[var(--color-text-primary)]">{{
                          directory.get(id)?.name ?? id
                        }}</span>
                      </div>
                      <button
                        type="button"
                        class="text-xs text-[var(--color-danger-text)] hover:underline"
                        (click)="removeMember(id)"
                      >
                        Remove
                      </button>
                    </div>
                  }
                  @if (memberEmployeeIds().length === 0) {
                    <div
                      class="rounded-lg border border-dashed border-[var(--color-border)] py-8 text-center"
                    >
                      <svg
                        class="mx-auto h-7 w-7 text-[var(--color-text-secondary)] opacity-40 mb-1.5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="1.5"
                          d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                      </svg>
                      <p class="text-xs text-[var(--color-text-secondary)]">
                        No team members added yet.
                      </p>
                      <p class="text-[11px] text-[var(--color-text-secondary)] opacity-60 mt-0.5">
                        You can add people to the project later.
                      </p>
                    </div>
                  }
                </div>
              </div>
            }

            @if (step() === 4) {
              <div data-testid="wizard-step-preview" class="flex flex-col gap-3">
                <div>
                  <h3 class="text-sm font-semibold text-[var(--color-text-primary)]">
                    Review & Confirm
                  </h3>
                  <p class="text-xs text-[var(--color-text-secondary)] mt-0.5">
                    Review your project details before creating.
                  </p>
                </div>
                <div
                  class="rounded-lg border border-[var(--color-border)] overflow-hidden bg-[var(--color-surface)]"
                >
                  <div
                    class="flex items-center gap-3 px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface-secondary)]/40"
                  >
                    @if (logoPreviewUrl(); as url) {
                      <img
                        data-testid="review-logo"
                        class="h-9 w-9 shrink-0 rounded-xl border border-[var(--color-border)] object-cover"
                        [src]="url"
                        alt=""
                      />
                    } @else {
                      <app-entity-icon
                        data-testid="review-icon"
                        class="shrink-0 [--entity-icon-size:2.25rem]"
                        [icon]="icon()"
                        [name]="name()"
                      />
                    }
                    <div>
                      <div class="text-sm font-bold text-[var(--color-text-primary)]">
                        {{ name() }}
                      </div>
                      <div class="text-xs text-[var(--color-text-secondary)]">
                        {{ identifier() }} &bull; {{ selectedCategoryName() }}
                      </div>
                    </div>
                  </div>
                  <dl class="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs px-4 py-3">
                    <div>
                      <dt class="text-[var(--color-text-secondary)]">Start Date</dt>
                      <dd class="font-semibold text-[var(--color-text-primary)] mt-0.5">
                        {{ startDate() || '—' }}
                      </dd>
                    </div>
                    <div>
                      <dt class="text-[var(--color-text-secondary)]">Target Date</dt>
                      <dd class="font-semibold text-[var(--color-text-primary)] mt-0.5">
                        {{ targetDate() || '—' }}
                      </dd>
                    </div>
                    <div>
                      <dt class="text-[var(--color-text-secondary)]">Allocated Hours</dt>
                      <dd
                        data-testid="review-allocated-hours"
                        class="font-semibold text-[var(--color-text-primary)] mt-0.5"
                      >
                        {{ allocatedHours() }}h
                        @if (capacity(); as cap) {
                          <span class="font-normal text-[var(--color-text-secondary)]"
                            >of {{ cap.maxAllocatedHours }}h max</span
                          >
                        }
                      </dd>
                    </div>
                    <div>
                      <dt class="text-[var(--color-text-secondary)]">Team Members</dt>
                      <dd class="font-semibold text-[var(--color-text-primary)] mt-0.5">
                        {{ memberEmployeeIds().length }} member(s)
                      </dd>
                    </div>
                    @if (logoFile(); as file) {
                      <div>
                        <dt class="text-[var(--color-text-secondary)]">Logo</dt>
                        <dd class="font-semibold text-[var(--color-accent)] mt-0.5 truncate">
                          {{ file.name }}
                        </dd>
                      </div>
                    }
                    @if (bannerFile(); as file) {
                      <div>
                        <dt class="text-[var(--color-text-secondary)]">Banner</dt>
                        <dd class="font-semibold text-[var(--color-accent)] mt-0.5 truncate">
                          {{ file.name }}
                        </dd>
                      </div>
                    }
                  </dl>
                </div>
                @if (description()) {
                  <div
                    class="rounded-lg border border-[var(--color-border)] px-4 py-3 bg-[var(--color-surface)]"
                  >
                    <dt class="text-xs text-[var(--color-text-secondary)] mb-0.5">Description</dt>
                    <dd class="text-sm text-[var(--color-text-primary)]">{{ description() }}</dd>
                  </div>
                }
              </div>
            }

            @if (errorMessage()) {
              <p
                class="text-xs font-medium text-[var(--color-danger-text)] bg-[var(--color-danger-subtle)] p-2.5 rounded-lg border border-[var(--color-danger-subtle)] mt-2"
                role="alert"
              >
                {{ errorMessage() }}
              </p>
            }
          </div>

          <!-- Footer -->
          <div class="proj-modal-footer">
            <div class="flex items-center gap-2">
              <span data-testid="cancel-button">
                <app-button variant="secondary" [disabled]="submitting()" (pressed)="closed.emit()"
                  >Cancel</app-button
                >
              </span>
              @if (step() > 1) {
                <span data-testid="back-button">
                  <app-button variant="secondary" [disabled]="submitting()" (pressed)="goBack()"
                    >Back</app-button
                  >
                </span>
              }
            </div>
            <div class="flex items-center gap-2">
              @if (step() < 4) {
                <span data-testid="next-button">
                  <app-button variant="primary" [disabled]="submitting()" (pressed)="goNext()"
                    >Continue</app-button
                  >
                </span>
              } @else {
                <span data-testid="submit-button">
                  <app-button variant="primary" [loading]="submitting()" (pressed)="submit()"
                    >Create Project</app-button
                  >
                </span>
              }
            </div>
          </div>
        </div>
      </div>
    }

    <app-person-picker-dialog
      [open]="pickerOpen()"
      title="Add members"
      subtitle="People who will work on this project"
      [search]="memberSearch"
      [disabledPeople]="stagedMembers()"
      (confirmed)="onMembersPicked($event)"
      (closed)="pickerOpen.set(false)"
    />
  `,
  styles: `
    .proj-modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1200;
      display: flex;
      align-items: center;
      justify-content: center;
      background-color: rgba(15, 23, 42, 0.5);
      padding: 1rem;
      overflow-y: auto;
      animation: projFadeIn 150ms ease-out;
    }

    .proj-modal {
      position: relative;
      display: flex;
      flex-direction: column;
      width: 100%;
      max-width: 680px;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 10px;
      box-shadow: var(--shadow-modal);
      overflow: visible;
      outline: none;
    }

    .proj-modal-header {
      display: flex;
      flex-direction: column;
      padding: 1.125rem 1.5rem 1.125rem;
      flex-shrink: 0;
    }

    .proj-modal-header-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 0.875rem;
    }

    .proj-modal-title {
      font-size: 1.0625rem;
      font-weight: 600;
      color: var(--color-text-primary);
      margin: 0;
      line-height: 1.3;
    }

    .proj-modal-subtitle {
      font-size: 0.8125rem;
      color: var(--color-text-secondary);
      margin: 0.125rem 0 0;
    }

    .proj-modal-close-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 1.75rem;
      height: 1.75rem;
      border-radius: 6px;
      border: none;
      background: transparent;
      color: var(--color-text-secondary);
      cursor: pointer;
      transition:
        background-color 120ms ease,
        color 120ms ease;
      margin-top: -0.125rem;
      flex-shrink: 0;
    }
    .proj-modal-close-btn:hover {
      background: var(--color-surface-secondary);
      color: var(--color-text-primary);
    }

    .proj-stepper-bar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      width: 100%;
    }

    .proj-step-tab {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      padding: 0.25rem 0.5rem;
      border-radius: 6px;
      border: none;
      background: transparent;
      color: var(--color-text-secondary);
      font-size: 0.8125rem;
      font-weight: 500;
      cursor: pointer;
      transition: color 120ms ease;
      user-select: none;
      white-space: nowrap;
    }
    .proj-step-tab:hover {
      color: var(--color-text-primary);
    }
    .proj-step-tab--active {
      color: var(--color-accent) !important;
      font-weight: 600;
    }
    .proj-step-tab--completed {
      color: var(--color-text-primary);
    }

    .proj-step-num {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 1.25rem;
      height: 1.25rem;
      border-radius: 4px;
      font-size: 0.6875rem;
      font-weight: 600;
      background: var(--color-surface-secondary);
      color: var(--color-text-secondary);
      border: 1px solid var(--color-border);
      transition: all 120ms ease;
      flex-shrink: 0;
    }
    .proj-step-tab--active .proj-step-num {
      background: var(--color-accent);
      color: var(--color-accent-contrast, #ffffff);
      border-color: var(--color-accent);
    }
    .proj-step-tab--completed .proj-step-num {
      background: color-mix(in srgb, var(--color-accent) 15%, var(--color-surface));
      color: var(--color-accent);
      border-color: color-mix(in srgb, var(--color-accent) 40%, var(--color-surface));
    }

    .proj-step-title {
      white-space: nowrap;
    }

    .proj-step-divider {
      flex: 1;
      height: 1px;
      background: var(--color-border);
      transition: background-color 150ms ease;
    }
    .proj-step-divider--completed {
      background: var(--color-accent);
    }

    .proj-modal-body {
      padding: 1.25rem 1.5rem 1rem;
      overflow: visible;
      flex: 1;
    }

    .proj-modal-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.875rem 1.5rem;
      border-top: 1px solid var(--color-border);
      background: var(--color-surface);
      border-radius: 0 0 10px 10px;
      flex-shrink: 0;
    }

    .proj-category-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.625rem 0.875rem;
      border-radius: 8px;
      border: 1px solid var(--color-border);
      background: var(--color-surface);
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--color-text-primary);
      cursor: pointer;
      transition:
        border-color 150ms ease,
        background-color 150ms ease,
        box-shadow 150ms ease;
      text-align: left;
      width: 100%;
    }
    .proj-category-card:hover {
      border-color: color-mix(in srgb, var(--color-border) 50%, var(--color-accent));
      background: var(--color-surface-secondary);
    }
    .proj-category-card--active {
      border-color: var(--color-accent);
      background: color-mix(in srgb, var(--color-accent) 8%, var(--color-surface));
      color: var(--color-accent);
      font-weight: 600;
      box-shadow: var(--shadow-card);
    }

    .proj-category-card--add {
      border-style: dashed;
      color: var(--color-text-secondary);
      justify-content: flex-start;
      gap: 0.5rem;
    }
    .proj-category-card--add:hover {
      color: var(--color-accent);
    }

    .proj-category-add-form {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.375rem 0.5rem;
    }

    .proj-category-add-actions {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      flex-shrink: 0;
    }
    .proj-category-add-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 6px;
      cursor: pointer;
      flex-shrink: 0;
    }
    .proj-category-add-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .proj-category-add-btn--confirm {
      border: none;
      background: var(--color-accent);
      color: var(--color-text-on-solid);
    }
    .proj-category-add-btn--cancel {
      border: 1px solid var(--color-border);
      background: var(--color-surface);
      color: var(--color-text-secondary);
    }

    .proj-media-field {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: 2.5rem;
      padding: 0.25rem 0.5rem;
      border: 1px solid var(--color-border);
      border-radius: 8px;
      background: var(--color-surface);
    }
    .proj-media-thumb,
    .proj-media-tile {
      width: 1.75rem;
      height: 1.75rem;
      flex-shrink: 0;
      border-radius: 0.5rem;
    }
    .proj-media-thumb {
      object-fit: cover;
    }
    .proj-media-tile {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: color-mix(in srgb, var(--color-accent) 14%, transparent);
      color: var(--color-accent);
    }
    .proj-media-link,
    .proj-media-remove {
      padding: 0.125rem 0.25rem;
      border: 0;
      border-radius: 0.375rem;
      background: none;
      font-size: 0.8125rem;
      font-weight: 500;
      white-space: nowrap;
      cursor: pointer;
    }
    .proj-media-link {
      color: var(--color-accent);
    }
    .proj-media-link:hover {
      text-decoration: underline;
    }
    .proj-media-input:focus-visible + .proj-media-link {
      outline: 2px solid var(--color-accent);
      outline-offset: 2px;
    }
    .proj-media-remove {
      margin-left: auto;
      color: var(--color-text-secondary);
    }
    .proj-media-remove:hover {
      color: var(--color-danger-text);
    }

    .proj-member-avatar {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 1.5rem;
      height: 1.5rem;
      border-radius: 999px;
      background: color-mix(in srgb, var(--color-accent) 15%, var(--color-surface));
      color: var(--color-accent);
      font-size: 0.625rem;
      font-weight: 700;
      flex-shrink: 0;
    }

    ::ng-deep .proj-date-range-field app-date-range-picker {
      width: 100%;
      display: block;
    }
    ::ng-deep .proj-date-range-field .drp-container {
      width: 100%;
      display: flex;
    }
    ::ng-deep .proj-date-range-field .drp-trigger {
      width: 100%;
      min-height: 2.25rem;
      padding: 0.375rem 0.75rem;
      border-radius: 6px;
      font-size: 0.8125rem;
      font-weight: 500;
      justify-content: flex-start;
      gap: 0.5rem;
    }
    ::ng-deep .proj-date-range-field .drp-popover {
      z-index: 100;
    }

    @keyframes projFadeIn {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
  `,
})
export class ProjectFormModalComponent implements OnInit {
  readonly limits = TEXT_LIMITS;
  protected readonly categoryStore = inject(ProjectCategoryStore);
  protected readonly directory = inject(EmployeeDirectoryStore);
  private readonly projectApi = inject(ProjectApiService);
  private readonly monitorApi = inject(ProjectMonitorApiService);
  /** Everyone who can join a project, not the caller's own (relationship-scoped, 50-person) directory page. */
  protected readonly memberSearch: PersonSearch = (text) =>
    this.projectApi.searchMemberCandidates(text);

  readonly steps = STEP_ITEMS;

  open = input(false);
  submitting = input(false);
  errorMessage = input<string>('');

  createSubmitted = output<CreateProjectPayload>();
  closed = output<void>();

  step = signal(1);
  name = signal('');
  identifier = signal('');
  categoryId = signal('');
  description = signal('');
  startDate = signal('');
  targetDate = signal('');
  allocatedHours = signal(0);
  icon = signal<string | null>(null);
  logoFile = signal<File | null>(null);
  protected readonly logoPreviewUrl = signal<string | null>(null);
  bannerFile = signal<File | null>(null);
  protected readonly bannerPreviewUrl = signal<string | null>(null);
  memberEmployeeIds = signal<readonly string[]>([]);
  pickerOpen = signal(false);
  errors = signal<Record<string, string>>({});

  /** The team's productive-hours ceiling for the picked members and dates (members x working days x daily hours). */
  protected readonly capacity = signal<ProjectCapacityCheckDto | null>(null);
  protected readonly capacityLoading = signal(false);
  protected readonly capacityFailed = signal(false);
  /** Once the user types an amount, a new ceiling no longer overwrites it; it is only checked against it. */
  private allocatedHoursEdited = false;

  protected readonly capacityHint = computed(() => {
    const cap = this.capacity();
    if (cap) {
      const people = cap.memberCount === 1 ? '1 person' : `${cap.memberCount} people`;
      const days = cap.workingDays === 1 ? '1 working day' : `${cap.workingDays} working days`;
      return `Max ${cap.maxAllocatedHours}h: ${people} x ${days} x ${cap.dailyHours}h/day`;
    }
    if (this.capacityLoading()) return "Calculating the team's max hours...";
    if (this.capacityFailed()) return "Could not calculate the team's max hours.";
    return "Pick the project dates to see the team's max hours.";
  });

  protected readonly overCapacityError = computed(() => {
    const cap = this.capacity();
    return cap && this.allocatedHours() > cap.maxAllocatedHours
      ? `Allocated hours cannot exceed the team's max of ${cap.maxAllocatedHours}h.`
      : '';
  });

  addingCategory = signal(false);
  newCategoryName = signal('');
  creatingCategory = signal(false);
  addCategoryError = signal('');

  constructor() {
    effect(() => {
      if (this.open()) {
        this.step.set(1);
        this.name.set('');
        this.identifier.set('');
        this.categoryId.set('');
        this.description.set('');
        this.startDate.set('');
        this.targetDate.set('');
        this.allocatedHours.set(0);
        this.icon.set(null);
        this.logoFile.set(null);
        this.bannerFile.set(null);
        this.memberEmployeeIds.set([]);
        this.pickerOpen.set(false);
        this.errors.set({});
        this.addingCategory.set(false);
        this.newCategoryName.set('');
        this.creatingCategory.set(false);
        this.addCategoryError.set('');
        this.allocatedHoursEdited = false;
      }
    });

    // Re-check the ceiling whenever the team or the dates change; the previous request is cancelled.
    effect((onCleanup) => {
      const startDate = this.startDate();
      const endDate = this.targetDate();
      const memberEmployeeIds = [...this.memberEmployeeIds()];
      this.capacity.set(null);
      this.capacityFailed.set(false);
      if (!this.open() || !startDate || !endDate || endDate < startDate) {
        this.capacityLoading.set(false);
        return;
      }
      this.capacityLoading.set(true);
      // One-shot call; onCleanup cancels it when the team or dates change first.
      const sub = this.monitorApi
        .checkProjectCapacity({ startDate, endDate, memberEmployeeIds })
        .pipe(take(1))
        .subscribe({
          next: (cap) => {
            this.capacity.set(cap);
            this.capacityLoading.set(false);
            if (!this.allocatedHoursEdited) this.allocatedHours.set(cap.maxAllocatedHours);
          },
          error: () => {
            this.capacityLoading.set(false);
            this.capacityFailed.set(true);
          },
        });
      onCleanup(() => sub.unsubscribe());
    });

    this.keepPreviewUrl(this.logoFile, this.logoPreviewUrl);
    this.keepPreviewUrl(this.bannerFile, this.bannerPreviewUrl);
  }

  private keepPreviewUrl(
    file: Signal<File | null>,
    previewUrl: WritableSignal<string | null>,
  ): void {
    effect((onCleanup) => {
      const current = file();
      if (!current) {
        previewUrl.set(null);
        return;
      }
      const url = URL.createObjectURL(current);
      previewUrl.set(url);
      onCleanup(() => URL.revokeObjectURL(url));
    });
  }

  ngOnInit(): void {
    this.categoryStore.loadCategories();
  }

  navigateToStep(targetStep: number): void {
    if (targetStep < this.step()) {
      this.step.set(targetStep);
    }
  }

  selectedCategoryName(): string {
    return this.categoryStore.categories().find((c) => c.id === this.categoryId())?.name ?? '';
  }

  startAddCategory(): void {
    this.addingCategory.set(true);
    this.newCategoryName.set('');
    this.addCategoryError.set('');
  }

  cancelAddCategory(): void {
    this.addingCategory.set(false);
    this.newCategoryName.set('');
    this.addCategoryError.set('');
  }

  async confirmAddCategory(): Promise<void> {
    const name = this.newCategoryName().trim();
    if (!name) {
      this.addCategoryError.set('Category name is required.');
      return;
    }

    this.creatingCategory.set(true);
    this.addCategoryError.set('');
    try {
      const category = await this.categoryStore.createCategory(name);
      this.categoryId.set(category.id);
      this.addingCategory.set(false);
      this.newCategoryName.set('');
    } catch (err) {
      this.addCategoryError.set(toSafeErrorMessage(err, 'Failed to create category.'));
    } finally {
      this.creatingCategory.set(false);
    }
  }

  allocatedHoursDisplay(): string {
    return String(this.allocatedHours());
  }

  onAllocatedHoursChange(value: string): void {
    this.allocatedHoursEdited = true;
    this.allocatedHours.set(value === '' ? 0 : Number(value));
    this.clearAllocatedHoursError();
  }

  useMaxHours(): void {
    const cap = this.capacity();
    if (!cap) return;
    this.allocatedHoursEdited = true;
    this.allocatedHours.set(cap.maxAllocatedHours);
    this.clearAllocatedHoursError();
  }

  /** The live over-max message takes over once the amount changes; a stale submit-time error must not linger. */
  private clearAllocatedHoursError(): void {
    if (!this.errors()['allocatedHours']) return;
    const next = { ...this.errors() };
    delete next['allocatedHours'];
    this.errors.set(next);
  }

  onDateRangeChange(range: { from: string; to: string }): void {
    this.startDate.set(range.from);
    this.targetDate.set(range.to);
  }

  onLogoFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // so choosing the same file again after Remove still fires change
    if (!file) return;
    this.logoFile.set(file);
    this.icon.set(null);
  }

  onIconChange(icon: string | null): void {
    this.icon.set(icon);
    if (icon) this.logoFile.set(null);
  }

  removePicture(): void {
    this.icon.set(null);
    this.logoFile.set(null);
  }

  onBannerFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // so choosing the same file again after Remove still fires change
    if (file) this.bannerFile.set(file);
  }

  /** Members already staged: listed as added in the picker. */
  protected readonly stagedMembers = computed<PersonPickerOption[]>(() =>
    this.memberEmployeeIds().map((id) => ({
      id,
      name: this.directory.get(id)?.name ?? 'Employee',
    })),
  );

  onMembersPicked(employeeIds: string[]): void {
    this.pickerOpen.set(false);
    const fresh = employeeIds.filter((id) => !this.memberEmployeeIds().includes(id));
    if (fresh.length === 0) return;
    this.memberEmployeeIds.update((ids) => [...ids, ...fresh]);
    void this.directory.ensureLoaded(fresh);
  }

  removeMember(employeeId: string): void {
    this.memberEmployeeIds.update((ids) => ids.filter((id) => id !== employeeId));
  }

  goBack(): void {
    this.step.update((s) => Math.max(1, s - 1));
  }

  goNext(): void {
    if (this.step() === 1) {
      if (!this.categoryId().trim()) {
        this.errors.set({ categoryId: 'Category is required.' });
        return;
      }
      this.errors.set({});
      this.step.set(2);
      return;
    }
    if (this.step() === 3) {
      const errors = this.validateDetails();
      this.errors.set(errors);
      if (Object.keys(errors).length > 0) return;
    }
    this.step.update((s) => Math.min(4, s + 1));
  }

  /** The form's own rules plus the team ceiling: allocated hours may not exceed the members' productive hours. */
  private validateDetails(): Record<string, string> {
    const errors = validateProjectForm(this.buildFields(), 'create');
    if (!errors['allocatedHours']) {
      if (this.capacityLoading())
        errors['allocatedHours'] = "Still calculating the team's max hours. Try again in a moment.";
      else if (this.overCapacityError()) errors['allocatedHours'] = this.overCapacityError();
    }
    return errors;
  }

  private buildFields(): ProjectFormFields {
    return {
      name: this.name(),
      identifier: this.identifier(),
      categoryId: this.categoryId(),
      startDate: this.startDate(),
      targetDate: this.targetDate(),
      releaseDate: '',
      allocatedHours: this.allocatedHours(),
    };
  }

  submit(): void {
    const fields = this.buildFields();
    const errors = this.validateDetails();
    this.errors.set(errors);
    if (Object.keys(errors).length > 0) {
      this.step.set(3);
      return;
    }

    this.createSubmitted.emit({
      categoryId: fields.categoryId,
      name: fields.name,
      identifier: fields.identifier,
      description: this.description(),
      startDate: fields.startDate,
      targetDate: fields.targetDate,
      releaseDate: null,
      color: '',
      actualHours: 0,
      defaultObjectiveAllocatedHours: fields.allocatedHours,
      logoFile: this.logoFile(),
      bannerFile: this.bannerFile(),
      icon: this.icon(),
      memberEmployeeIds: this.memberEmployeeIds(),
    });
  }
}
