import { Component, Input, OnInit, OnChanges, SimpleChanges, NgZone, inject } from '@angular/core';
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
import { MatDialog } from '@angular/material/dialog';
import { ReviewDialog } from '../review-dialog';

// Child panels
//import { AgentThinkingPanel } from '../agent-thinking-panel';
//import { ExtractionView } from '../extraction-view'; // <-- ensure path matches your project
import { MockAgentService } from '../services/mock-agent-service';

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
    MatProgressSpinnerModule,
    //AgentThinkingPanel,
    //ExtractionView
  ],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css']
})
export class Dashboard implements OnInit, OnChanges {
  @Input() newEntry: any;

  // Core state
  entries: FundEntry[] = [];
  searchTerm: string = '';

  // TOC state
  activeTOC: any[] = [];
  activeDoc: string = '';
  loadingTOC: boolean = false;
  tocReady: boolean = false;

  // Upload modal state
  pdfFile: File | null = null;
  loadingUpload = false;
  maxDate: string = new Date().toISOString().split('T')[0];

  // TOC Edit state/results
  editedRows: any[] = [];
  savingEdited = false;
  lastSavedCsvPath: string = '';
  lastSavedJsonPath: string = '';
  lastSavedHierarchy: any = null;
  tocFile: File | null = null;
  uploadingTocFile = false;

  // Processing state
  isProcessing: boolean = false;
  extractionProgress: ExtractionProgress[] = [];
  showAgentPanel: boolean = false;
  displayedColumns: string[] = ['company', 'upload_date', 'uploader_name', 'status', 'actions'];
  processingStages: { base: string; company: string; stage: string }[] = [];

  private zone = inject(NgZone);

  constructor(
    private router: Router,
    private dialog: MatDialog,
    private mockAgentService: MockAgentService
  ) { }

  // Lifecycle
  ngOnInit(): void {
    this.loadEntries();
    this.startPollingStages();


    document.getElementById('tocModal')?.addEventListener('hidden.bs.modal', () => {
      this.tocReady = false;
      this.lastSavedCsvPath = '';
      this.lastSavedJsonPath = '';
      this.lastSavedHierarchy = null;
      this.editedRows = [];
      this.tocFile = null;
    });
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

    fetch('http://localhost:5000/fund/upload', { method: 'POST', body: formData })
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

  // TOC file replacement
  onTocFileChange(event: any): void {
    this.tocFile = event.target.files[0];
  }

  uploadTocFile(): void {
    if (!this.tocFile) {
      alert('❌ Please select a CSV or JSON file to upload.');
      return;
    }
    if (!this.activeDoc) {
      alert('❌ No active document.');
      return;
    }
    const filename = this.tocFile.name.toLowerCase();
    if (!filename.endsWith('.csv') && !filename.endsWith('.json')) {
      alert('❌ Only CSV (.csv) or JSON (.json) files are accepted.');
      return;
    }

    this.uploadingTocFile = true;
    const formData = new FormData();
    formData.append('file', this.tocFile);
    formData.append('doc', this.activeDoc);

    fetch('http://localhost:5000/fund/api/replace_toc_file', { method: 'POST', body: formData })
      .then(res => res.json())
      .then(data => {
        this.uploadingTocFile = false;
        if (data.success) {
          this.showToast(`✅ ${data.message}`);
          this.lastSavedCsvPath = filename.endsWith('.csv') ? data.path : '';
          this.lastSavedJsonPath = filename.endsWith('.json') ? data.path : '';

          const modalEl = document.getElementById('tocModal');
          const modal = (window as any).bootstrap.Modal.getInstance(modalEl);
          if (modal) modal.hide();

          setTimeout(() => {
            const entry = this.getEntryByFilename(this.activeDoc);
            if (entry) this.showTOC(entry);
          }, 500);
        } else {
          alert(`❌ ${data.message || 'Failed to upload TOC file'}`);
        }
      })
      .catch(err => {
        this.uploadingTocFile = false;
        console.error('Upload TOC file error', err);
        alert('❌ Error uploading TOC file.');
      });
  }

  // TOC view
  showTOC(entry: any): void {
    const filename = entry.pdf_filename;
    this.loadingTOC = true;
    this.tocReady = false;
    fetch(`http://localhost:5000/fund/get_toc/${filename}`)
      .then(res => res.json())
      .then(tocData => {
        if (!tocData || !tocData.toc || tocData.toc.length === 0) {
          this.loadingTOC = false;
          alert('⚠️ TOC is still empty. Please try again in a few seconds.');
          return;
        }
        this.activeTOC = tocData.toc;
        this.activeDoc = filename;
        this.tocReady = true;
        this.loadingTOC = false;
        this.editedRows = this.buildEditableRowsFromActiveTOC();
        const modal = new (window as any).bootstrap.Modal(document.getElementById('tocModal'));
        modal.show();
      })
      .catch(err => {
        this.loadingTOC = false;
        this.tocReady = false;
        console.error('❌ TOC load error:', err);
        alert('TOC is being generated. Please wait a moment and try again.');
      });
  }

  buildEditableRowsFromActiveTOC(): any[] {
    const rows: any[] = [];
    let tagI = 1;
    this.activeTOC.forEach((sec: any) => {
      const sectionTitle = sec.title || '';
      const sectionStart = sec.page ?? null;
      const sectionEnd = sec.page ?? null;
      if (!sec.subsections || sec.subsections.length === 0) {
        rows.push({
          'TOC Tag ID': `${tagI}.1`,
          'Section No. (Roman)': '',
          'Section': sectionTitle,
          'Sub-section': '',
          'Start Page#': sectionStart,
          'End Page#': sectionEnd
        });
      } else {
        let tagJ = 1;
        sec.subsections.forEach((sub: any) => {
          rows.push({
            'TOC Tag ID': `${tagI}.${tagJ}`,
            'Section No. (Roman)': '',
            'Section': sectionTitle,
            'Sub-section': sub.title || '',
            'Start Page#': sub.page ?? null,
            'End Page#': sub.page ?? null
          });
          tagJ += 1;
        });
      }
      tagI += 1;
    });
    return rows;
  }

  saveEditedTOC(): void {
    if (!this.activeDoc) {
      alert('❌ No active document.');
      return;
    }
    this.savingEdited = true;
    const body = { pdfName: this.activeDoc, rows: this.editedRows };
    fetch('http://localhost:5000/fund/api/save_toc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
      .then(res => res.json())
      .then(data => {
        this.savingEdited = false;
        if ((data as any).error) {
          alert(`❌ ${data.error}`);
          return;
        }
        this.lastSavedCsvPath = (data as any).csvPath || '';
        this.lastSavedJsonPath = (data as any).jsonPath || '';
        this.lastSavedHierarchy = (data as any).hierarchy || null;
        this.showToast('✅ Edited TOC saved and set as canonical.');
      })
      .catch(err => {
        this.savingEdited = false;
        console.error('api/save_toc error', err);
        alert('❌ Failed to save edited TOC.');
      });
  }

  rebuildFromCsv(entry: any): void {
    if (!entry || !entry.pdf_filename) {
      alert('❌ Invalid entry.');
      return;
    }
    const doc = entry.pdf_filename;
    fetch(`http://localhost:5000/fund/save_toc/${encodeURIComponent(doc)}`)
      .then(res => res.json())
      .then(data => {
        if ((data as any).error) {
          alert(`❌ ${data.error}`);
          return;
        }
        this.lastSavedCsvPath = (data as any).csvPath || '';
        this.lastSavedJsonPath = (data as any).jsonPath || '';
        this.lastSavedHierarchy = (data as any).hierarchy || null;
        this.showToast(`✅ Rebuilt from CSV. JSON updated.`);
        this.tocReady = true;
      })
      .catch(err => {
        console.error('save_toc error', err);
        alert('❌ Failed to rebuild from CSV.');
      });
  }

  // Processing
  processEntry(entry: FundEntry): void {
    if (entry.processing) return;

    // Optimistic UI
    entry.processing = true;
    entry.status = 'Processing';

    const base = entry.pdf_filename.replace('.pdf', '').toLowerCase().replace(/[^a-z0-9]/g, '_');
    const processingList: string[] = JSON.parse(localStorage.getItem('processingEntries') || '[]');
    if (!processingList.includes(entry.pdf_filename)) {
      processingList.push(entry.pdf_filename);
      localStorage.setItem('processingEntries', JSON.stringify(processingList));
    }

    // Start backend processing
    fetch(`http://localhost:5000/fund/process/${base}`, { method: 'POST' })
      .then(res => res.json())
      .then(data => {
        if (data.success) {

          // Initialize session stage
          this.processingStages.push({
            base,
            company: entry.company,
            stage: 'Starting analysis...'
          });

          // Start backend processing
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
      fetch('http://localhost:5000/fund/get_all_dhrps')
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
    fetch(`http://localhost:5000/fund/status/${base}`)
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


  viewQA(doc: string): void {
    const baseName = doc.replace(/\.pdf$/i, '');
    this.router.navigate(['fund', 'qa-viewer', baseName]);
  }

  deleteDoc(doc: string): void {
    fetch(`http://localhost:5000/fund/delete/${doc}`, { method: 'POST' })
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
    fetch('http://localhost:5000/fund/get_all_dhrps')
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

  openReviewDialog(item: any): void {
    this.dialog.open(ReviewDialog, {
      width: '700px',
      data: item
    });
  }
}
