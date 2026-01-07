// src/app/dashboard/dashboard.ts
import {
  Component,
  Input,
  OnInit,
  OnChanges,
  SimpleChanges,
  NgZone,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';

// Angular Material
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// Types
type FundEntry = {
  company: string;
  bse_code?: string;
  upload_date: string;
  uploader_name: string;
  promoter?: string;
  pdf_filename: string;
  status: string;
  toc_verified?: boolean;
  processing: boolean;
};

type ExtractionProgress = {
  field: string;
  status: 'pending' | 'extracting' | 'validating' | 'complete' | 'flagged';
  confidence: number;
  value?: string;
  validatorNotes?: string;
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatTableModule,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatIconModule,
    MatInputModule,
    MatFormFieldModule,
    MatProgressSpinnerModule
  ],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css']
})
export class Dashboard implements OnInit, OnChanges {
  @Input() newEntry: any;

  // Core state
  entries: FundEntry[] = [];
  searchTerm: string = '';

  // Simple TOC viewer state (dashboard modal)
  tocViewerTOC: any[] = [];
  tocViewerDoc: string = '';
  loadingTOC: boolean = false;

  // Upload modal state
  pdfFile: File | null = null;
  loadingUpload = false;
  maxDate: string = new Date().toISOString().split('T')[0];

  // Processing state
  isProcessing: boolean = false;
  displayedColumns: string[] = ['company', 'bse_code', 'promoters', 'upload_date', 'uploader_name', 'status', 'actions'];
  processingStages: { base: string; company: string; stage: string }[] = [];

  private zone = inject(NgZone);

  constructor(
    private router: Router
  ) { }

  // Lifecycle
  ngOnInit(): void {
    this.loadEntries();
    this.startPollingStages();

  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['newEntry'] && this.newEntry) {
      this.entries.unshift({ ...this.newEntry, processing: false });
    }
  }

  // Filtering
  get filteredEntries(): FundEntry[] {
    const term = this.searchTerm.trim().toLowerCase();
    if (!term) return this.entries;
    return this.entries.filter(entry =>
      entry.company?.toLowerCase().includes(term) ||
      entry.bse_code?.toLowerCase().includes(term) ||
      entry.promoter?.toLowerCase().includes(term)
    );
  }

  // Upload modal
  openUploadModal(): void {
    const modal = new (window as any).bootstrap.Modal(document.getElementById('uploadModal'));
    modal.show();
  }

  onFileChange(event: any): void {
    this.pdfFile = event.target.files[0];
  }

  onSubmit(form: any): void {
    this.loadingUpload = true;
    const formData = new FormData();
    formData.append('company', form.value.company);
    formData.append('bse_code', form.value.bse_code);
    formData.append('upload_date', form.value.upload_date);
    formData.append('uploader_name', form.value.uploader_name);
    formData.append('promoter', form.value.promoter);
    formData.append('pdf', this.pdfFile as Blob);

    fetch('http://localhost:5000/drhp/upload', { method: 'POST', body: formData })
      .then(res => res.json())
      .then(data => {
        this.loadingUpload = false;
        if (data.success) {
          const modalEl = document.getElementById('uploadModal');
          const modal = (window as any).bootstrap.Modal.getInstance(modalEl);
          modal?.hide();
          form.resetForm();
          this.pdfFile = null;

          this.entries.unshift({
            ...data.entry,
            status: 'New',
            processing: false
          });

        } else {
          alert(`❌ Upload failed: ${data.message}`);
        }
      })
      .catch(err => {
        this.loadingUpload = false;
        alert('❌ Upload error.');
        console.error(err);
      });
  }

  // TOC view - inline modal viewer (same behavior as TocViewer component)
  showTOC(entry: any): void {
    if (!entry || !entry.pdf_filename) {
      return;
    }
    const filename = entry.pdf_filename;
    this.tocViewerDoc = filename;
    this.loadingTOC = true;
    this.tocViewerTOC = [];

    fetch(`http://localhost:5000/drhp/get_toc/${filename}`)
      .then(res => res.json())
      .then(data => {
        this.loadingTOC = false;
        if (!data || !data.toc || data.toc.length === 0) {
          alert('TOC is still being generated or not available yet. Please try again later.');
          return;
        }
        this.tocViewerTOC = data.toc;
        const modal = new (window as any).bootstrap.Modal(document.getElementById('tocViewerModal'));
        modal.show();
      })
      .catch(() => {
        this.loadingTOC = false;
        alert('Failed to load TOC.');
      });
  }

  closeTocViewer(): void {
    const modalEl = document.getElementById('tocViewerModal');
    const modal = (window as any).bootstrap.Modal.getInstance(modalEl);
    modal?.hide();
  }

  // Processing
  processEntry(entry: FundEntry): void {
    if (entry.processing) return;

    entry.processing = true;
    entry.status = 'Processing';

    // ✅ base name matches filename.json
    const base = entry.pdf_filename.replace('.pdf', '');

    const processingList: string[] = JSON.parse(localStorage.getItem('processingEntries') || '[]');
    if (!processingList.includes(entry.pdf_filename)) {
      processingList.push(entry.pdf_filename);
      localStorage.setItem('processingEntries', JSON.stringify(processingList));
    }

    fetch(`http://localhost:5000/drhp/process/${base}`, { method: 'POST' })
      .then(res => res.json())
      .then(data => {
        if (data.success) {

          // Initialize stage
          this.processingStages.push({
            base,
            company: entry.company,
            stage: 'Starting analysis...'
          });

          this.checkUntilActive(entry);
        } else {
          entry.processing = false;
          this.removeFromProcessing(entry.pdf_filename);
          alert(`❌ Processing failed: ${data.message}`);
        }
      })
      .catch(() => {
        entry.processing = false;
        this.removeFromProcessing(entry.pdf_filename);
        alert('❌ Error during processing');
      });
  }


  removeFromProcessing(filename: string): void {
    const list = JSON.parse(localStorage.getItem('processingEntries') || '[]').filter((f: string) => f !== filename);
    localStorage.setItem('processingEntries', JSON.stringify(list));
  }

  checkUntilActive(entry: FundEntry): void {
    const check = () => {
      fetch('http://localhost:5000/drhp/get_all_dhrps')
        .then(res => res.json())
        .then((data: any[]) => {
          const updated = data.find((e: any) => e.pdf_filename === entry.pdf_filename);
          if (updated && (updated.status === 'Active' || updated.status === 'Completed')) {
            entry.status = 'Completed';
            entry.processing = false;
            this.removeFromProcessing(entry.pdf_filename);

            const msg = document.getElementById('completionMessage');
            if (msg) msg.textContent = `✅ Processing completed for ${updated.company}`;
            const modalEl = document.getElementById('completionModal');
            const modal = new (window as any).bootstrap.Modal(modalEl);
            modal.show();

            // Auto-refresh after 2 seconds
            setTimeout(() => {
              modal.hide();
              window.location.reload();
            }, 2000);

            // Also refresh if they click anywhere (dismiss the modal manually)
            modalEl?.addEventListener('hidden.bs.modal', () => {
              window.location.reload();
            }, { once: true });
          } else {
            setTimeout(check, 30000);
          }
        })
        .catch(() => setTimeout(check, 30000));
    };
    check();
  }

  // Polling
  getProcessingStage(base: string, company: string): void {
    fetch(`http://localhost:5000/drhp/status/${base}`)
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          const existing = this.processingStages.find(s => s.base === base);
          if (existing) {
            existing.stage = data.stage;
          } else {
            this.processingStages.push({ base, company, stage: data.stage });
          }

          const entry = this.entries.find(e =>
            e.pdf_filename.replace('.pdf', '').toLowerCase().replace(/[^a-z0-9]/g, '_') === base
          );
          if (entry && (data.status === 'Active' || data.status === 'Completed')) {
            entry.status = 'Completed';
            entry.processing = false;
            this.removeFromProcessing(entry.pdf_filename);

            // Remove from stages
            this.processingStages = this.processingStages.filter(s => s.base !== base);
          }
        }
      })
      .catch(() => { /* silent */ });
  }

  startPollingStages(): void {
    setInterval(() => {
      this.entries
        .filter(e => e.status === 'Processing')
        .forEach(e => {
          const base = e.pdf_filename.replace('.pdf', '').toLowerCase().replace(/[^a-z0-9]/g, '_');
          this.getProcessingStage(base, e.company);
        });
    }, 5000);
  }

  // Helpers
  showToast(message: string): void {
    const toastBody = document.getElementById('uploadToastBody');
    if (toastBody) toastBody.innerText = message;
    const toast = new (window as any).bootstrap.Toast(document.getElementById('uploadToast'));
    toast.show();
  }

  viewRisk(doc: string): void {
    this.router.navigate(['/risk-viewer', doc]);
  }

  viewQA(doc: string): void {
    const baseName = doc.replace(/\.pdf$/i, '');
    this.router.navigate(['drhp', 'qa-viewer', baseName]);
  }

  deleteDoc(doc: string): void {
    fetch(`http://localhost:5000/drhp/delete/${doc}`, { method: 'POST' })
      .then(() => {
        this.entries = this.entries.filter((e: any) => e.pdf_filename !== doc);
      })
      .catch(() => alert('Delete failed.'));
  }

  getEntryByFilename(filename: string): any {
    return this.entries.find((e: any) => e.pdf_filename === filename);
  }

  statusBadgeClass(status: string): string {
    const s = (status || '').toLowerCase();
    if (s === 'new') return 'badge-new';
    if (s === 'processing') return 'badge-processing';
    if (s === 'completed' || s === 'active') return 'badge-completed';
    return 'badge-unknown';
  }

  getProgressIcon(status: string): string {
    switch (status) {
      case 'pending': return 'radio_button_unchecked';
      case 'extracting': return 'autorenew';
      case 'validating': return 'fact_check';
      case 'complete': return 'check_circle';
      case 'flagged': return 'flag';
      default: return 'help';
    }
  }

  getProgressClass(status: string): string {
    switch (status) {
      case 'pending': return 'status-pending';
      case 'extracting': return 'status-extracting';
      case 'validating': return 'status-validating';
      case 'complete': return 'status-complete';
      case 'flagged': return 'status-flagged';
      default: return 'status-pending';
    }
  }

  // Data loading
  loadEntries(): void {
    const processingList: string[] = JSON.parse(localStorage.getItem('processingEntries') || '[]');
    fetch('http://localhost:5000/drhp/get_all_dhrps')
      .then(res => res.json())
      .then((data: any[]) => {
        this.entries = data.map((e: any) => {
          const status = (e.status || '').toString();
          const isProcessing =
            processingList.includes(e.pdf_filename) &&
            (status === 'Processing');
          return { ...e, status, processing: isProcessing };
        });
      })
      .catch(() => alert('Failed to load DHRP entries.'));
  }
}
