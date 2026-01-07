import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { ReviewDialog } from './review-dialog';
import { MockAgentService } from './services/mock-agent-service';
import { ExtractionProgress } from './models/fund.model';

@Component({
  selector: 'app-extraction-view',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatIconModule,
    MatButtonModule
  ],
  templateUrl: './extraction-view.html',
  styleUrls: ['./extraction-view.css']
})
export class ExtractionView implements OnInit, OnDestroy {
  extractionProgress: ExtractionProgress[] = [];
  private destroy$ = new Subject<void>();

  constructor(
    private mockAgentService: MockAgentService,
    private dialog: MatDialog
  ) {}

  ngOnInit(): void {
    this.mockAgentService.getExtractionProgress()
      .pipe(takeUntil(this.destroy$))
      .subscribe(progress => {
        // Always replace with the latest array from the service
        this.extractionProgress = [...progress];
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  getProgressClass(status: string): string {
    switch (status) {
      case 'pending': return 'status-pending';
      case 'extracting': return 'status-extracting';
      case 'validating': return 'status-validating';
      case 'complete': return 'status-complete';
      case 'flagged': return 'status-flagged';
      default: return '';
    }
  }

  getProgressIcon(status: string): string {
    switch (status) {
      case 'pending': return 'hourglass_empty';
      case 'extracting': return 'sync';
      case 'validating': return 'rule';
      case 'complete': return 'check_circle';
      case 'flagged': return 'report_problem';
      default: return 'help';
    }
  }

  getConfidenceClass(confidence: number): string {
    const percent = confidence * 100;
    if (percent < 70) return 'low';
    if (percent < 85) return 'medium';
    return 'high';
  }

  openReviewDialog(item: ExtractionProgress): void {
    this.dialog.open(ReviewDialog, {
      width: '700px',
      data: item
    });
  }

  stopProcessing(): void {
    this.mockAgentService.stopProcessing();
  }
}
