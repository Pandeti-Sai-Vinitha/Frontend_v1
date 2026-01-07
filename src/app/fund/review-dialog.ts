// src/app/review-dialog.ts
import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { HttpClient } from '@angular/common/http';

import { ExtractionProgress } from './models/fund.model';

@Component({
  selector: 'app-review-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule
  ],
  templateUrl: './review-dialog.html',
  styleUrls: ['./review-dialog.css']
})
export class ReviewDialog {
  editedValue: string;
  private apiBase = 'http://localhost:5000/fund'; // adjust to your Flask server origin

  constructor(
    public dialogRef: MatDialogRef<ReviewDialog>,
    @Inject(MAT_DIALOG_DATA) public data: ExtractionProgress,
    private http: HttpClient
  ) {
    this.editedValue = data.value || '';
  }

  /** Confidence class for styling */
  getConfidenceClass(): string {
    const percent = this.data.confidence * 100;
    if (percent <= 75) return 'medium'; // yellow
    if (percent < 85) return 'medium';
    return 'high';
  }

  /** Source section mapping */
  getSourceSection(): string {
    const sourceMap: { [key: string]: string } = {
      'Fund Name': 'Notes to Financial statements - Section 1.2',
      'Inception Date': 'Notes to Financial statements - Section 1.3',
      'Benchmark': 'Summary - Investment Objectives',
      'Investment Strategy': 'Summary - Fund Management Approach',
      'Purchases and redemptions of creation units': 'Purchases and redemptions of creation units - Section 4.1'
    };
    return sourceMap[this.data.field] || 'Unknown section';
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onReject(): void {
    // Notify backend of rejection
    this.http.post(`${this.apiBase}/status/${encodeURIComponent(this.data.field)}/review`, {
      action: 'reject',
      field: this.data.field,
      value: this.data.value
    }).subscribe(() => {
      this.dialogRef.close({ action: 'reject' });
    });
  }

  onApprove(): void {
    // Notify backend of approval with edited value
    this.http.post(`${this.apiBase}/status/${encodeURIComponent(this.data.field)}/review`, {
      action: 'approve',
      field: this.data.field,
      value: this.editedValue
    }).subscribe(() => {
      this.dialogRef.close({
        action: 'approve',
        value: this.editedValue
      });
    });
  }
}
