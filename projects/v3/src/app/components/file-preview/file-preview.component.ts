import { ChangeDetectorRef, Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular/lazy';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { UtilsService } from '@v3/services/utils.service';

export type FilePreviewKind = 'image' | 'video' | 'audio' | 'pdf' | 'office' | 'text' | 'html' | 'unsupported';

export interface PreviewFile {
  url?: string;
  name?: string;
  filename?: string;
  extension?: string;
  mimetype?: string;
  type?: string;
  size?: number;
  handle?: string;
  localPdf?: Blob;
  allowOfficeViewer?: boolean;
}

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'avif', 'ico']);
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'ogv', 'm4v']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'm4a', 'aac', 'flac', 'oga', 'ogg']);
const TEXT_EXTENSIONS = new Set(['txt', 'csv', 'json', 'md', 'log', 'xml']);
const OFFICE_EXTENSIONS = new Set(['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx']);
const OFFICE_MIMES = new Set([
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);
const PLAYABLE_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/ogg', 'video/x-m4v']);
const TEXT_PREVIEW_LIMIT = 1_000_000;

/**
 * The files CDN sends X-Frame-Options: DENY, and the app frame-src policy does
 * not allow that origin, so the file itself cannot be framed. Images and
 * playable media use native elements. PDFs use same-origin Blob URLs.
 * Office documents are framed from Microsoft's viewer.
 */
export function resolvePreviewKind(file: PreviewFile | null | undefined, url: string): FilePreviewKind {
  const mimeKind = kindFromMime(file?.mimetype) || kindFromMime(file?.type);
  if (mimeKind) {
    return mimeKind;
  }
  const extension = extensionFrom(file?.name) || extensionFrom(file?.filename)
    || file?.extension?.trim().replace(/^\./, '').toLowerCase() || extensionFrom(url) || extensionFrom(file?.url);
  return kindFromExtension(extension);
}

@Component({
  standalone: false,
  selector: 'app-file-preview',
  templateUrl: './file-preview.component.html',
  styleUrls: ['file-preview.component.scss']
})
export class FilePreviewComponent implements OnInit, OnDestroy {
  url = '';
  file: PreviewFile = {};

  kind: FilePreviewKind = 'unsupported';
  loading = false;
  loadFailed = false;
  textContent = '';
  safeResourceUrl: SafeResourceUrl | null = null;

  private objectUrl: string | null = null;
  private destroyed = false;

  constructor(
    public modalController: ModalController,
    public sanitizer: DomSanitizer,
    private utils: UtilsService,
    private ngZone: NgZone,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): Promise<void> {
    return this.prepare();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.revokeObjectUrl();
  }

  get previewSource(): string {
    return this.url || this.file?.url || '';
  }

  get fileName(): string {
    return this.file?.name || this.file?.filename || 'file';
  }

  get canDownload(): boolean {
    return !!this.downloadUrl;
  }

  get showDownloadFallback(): boolean {
    return !this.loading && (this.kind === 'unsupported' || this.loadFailed);
  }

  download(): void {
    const target = this.downloadUrl;
    if (!target) {
      return;
    }
    if (this.file?.localPdf) {
      this.utils.downloadFile(target, this.fileName);
      return;
    }
    window.open(target, '_system');
  }

  get downloadUrl(): string | null {
    return this.file?.localPdf ? this.objectUrl : this.file?.url || this.url;
  }

  close(): void {
    this.modalController.dismiss();
  }

  markFailed(): void {
    this.loadFailed = true;
  }

  private async prepare(): Promise<void> {
    if (this.file?.localPdf) {
      this.kind = 'pdf';
      this.setBlobPreview(this.file.localPdf, 'application/pdf');
      return;
    }

    const source = this.previewSource;
    this.kind = source ? resolvePreviewKind(this.file, source) : 'unsupported';

    if (this.kind === 'office') {
      if (this.file?.allowOfficeViewer !== false && source.startsWith('https://')) {
        this.safeResourceUrl = this.sanitizer.bypassSecurityTrustResourceUrl(officeViewerUrl(source));
      } else {
        this.kind = 'unsupported';
      }
      return;
    }

    if (this.kind === 'pdf' || this.kind === 'text' || this.kind === 'html') {
      await this.loadFetchedPreview(source);
    }
  }

  private async loadFetchedPreview(source: string): Promise<void> {
    this.loading = true;
    try {
      const response = await fetch(source);
      if (!response.ok) {
        throw new Error(`Preview request failed (${response.status})`);
      }
      if (this.destroyed) {
        return;
      }
      if (this.kind === 'text') {
        const text = await response.text();
        if (this.destroyed) {
          return;
        }
        if (text.length > TEXT_PREVIEW_LIMIT) {
          throw new Error('Preview text is too large');
        }
        this.textContent = text;
        return;
      }

      const blob = await response.blob();
      const type = this.kind === 'pdf' ? 'application/pdf' : 'text/html';
      this.setBlobPreview(blob, type);
    } catch {
      if (!this.destroyed) {
        this.loadFailed = true;
      }
    } finally {
      if (!this.destroyed) {
        // Zoneless change detection does not refresh the modal after fetch.
        // Without this, the spinner stays up until the next click (closing it).
        this.ngZone.run(() => {
          this.loading = false;
          this.cdr.markForCheck();
        });
      }
    }
  }

  private setBlobPreview(blob: Blob, type: string): void {
    if (this.destroyed) {
      return;
    }
    const typedBlob = blob.type === type ? blob : new Blob([blob], { type });
    this.objectUrl = URL.createObjectURL(typedBlob);
    this.safeResourceUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl);
  }

  private revokeObjectUrl(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}

function officeViewerUrl(source: string): string {
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(source)}`;
}

function kindFromMime(raw?: string): FilePreviewKind | null {
  const mime = `${raw || ''}`.toLowerCase().split(';')[0].trim();
  if (!mime || mime === 'application/octet-stream') {
    return null;
  }
  if (mime.startsWith('image/')) {
    return 'image';
  }
  if (mime === 'application/pdf') {
    return 'pdf';
  }
  if (mime.startsWith('audio/')) {
    return 'audio';
  }
  if (mime.startsWith('video/')) {
    return PLAYABLE_VIDEO_MIMES.has(mime) ? 'video' : 'unsupported';
  }
  if (mime === 'text/html') {
    return 'html';
  }
  if (mime.startsWith('text/')) {
    return 'text';
  }
  if (OFFICE_MIMES.has(mime)) {
    return 'office';
  }
  return null;
}

function kindFromExtension(extension: string): FilePreviewKind {
  if (IMAGE_EXTENSIONS.has(extension)) {
    return 'image';
  }
  if (VIDEO_EXTENSIONS.has(extension)) {
    return 'video';
  }
  if (AUDIO_EXTENSIONS.has(extension)) {
    return 'audio';
  }
  if (extension === 'pdf') {
    return 'pdf';
  }
  if (OFFICE_EXTENSIONS.has(extension)) {
    return 'office';
  }
  if (TEXT_EXTENSIONS.has(extension)) {
    return 'text';
  }
  if (extension === 'html' || extension === 'htm') {
    return 'html';
  }
  return 'unsupported';
}

function extensionFrom(value?: string): string {
  if (!value) {
    return '';
  }
  const path = value.split(/[?#]/)[0];
  const base = path.split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) {
    return '';
  }
  return base.slice(dot + 1).toLowerCase();
}
