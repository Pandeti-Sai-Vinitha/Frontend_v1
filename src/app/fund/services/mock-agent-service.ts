import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, interval, Subscription } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { catchError } from 'rxjs/operators';
import { AgentThinking, ExtractionProgress } from '../models/fund.model';

@Injectable({
  providedIn: 'root'
})
export class MockAgentService {
  private agentThinking$ = new BehaviorSubject<AgentThinking | null>(null);
  private extractionProgress$ = new BehaviorSubject<ExtractionProgress[]>([]);
  private isProcessing$ = new BehaviorSubject<boolean>(false);

  private apiBase = 'http://localhost:5000/fund';
  private pollSub?: Subscription;

  constructor(private http: HttpClient) {}

  getAgentThinking(): Observable<AgentThinking | null> {
    return this.agentThinking$.asObservable();
  }

  getExtractionProgress(): Observable<ExtractionProgress[]> {
    return this.extractionProgress$.asObservable();
  }

  getProcessingStatus(): Observable<boolean> {
    return this.isProcessing$.asObservable();
  }

  startMockProcessing(base: string): void {
    this.startProcessing(base);
  }

  private startProcessing(base: string): void {
    this.isProcessing$.next(true);
    this.extractionProgress$.next([]);
    this.agentThinking$.next(null);
    this.stopPolling();
    this.fetchDetails(base);
    this.pollSub = interval(2000).subscribe(() => this.fetchDetails(base));
  }

  private fetchDetails(base: string): void {
    this.http.get<any>(`${this.apiBase}/status/${encodeURIComponent(base)}/details`)
      .pipe(
        catchError(err => {
          console.error('Error fetching details', err);
          this.isProcessing$.next(false);
          this.agentThinking$.next(null);
          this.extractionProgress$.next([]);
          throw err;
        })
      )
      .subscribe(resp => {
        if (!resp?.success || !resp?.data) {
          this.isProcessing$.next(false);
          return;
        }

        const { answers = {}, milestones = {}, reasoningSteps = {}, validationSteps = {}, done = false } = resp.data;
        const current = this.extractionProgress$.value.slice();

        Object.keys(milestones).forEach(field => {
          const m = milestones[field] || [];
          if (m.length === 0) return;

          const value = answers[field] ?? '';
          const status = this.deriveStatus(m, value);
          const confidence = this.estimateConfidence(value, validationSteps[field]);

          const item: ExtractionProgress = { field, value, confidence, status };

          if (status === 'flagged' || confidence <= 0.75) {
            item.status = 'flagged';
            item.validatorNotes = 'Low confidence. Requires human validation.';
          }

          const existingIndex = current.findIndex(p => p.field === field);
          if (existingIndex >= 0) {
            current[existingIndex] = item;
          } else {
            current.push(item);
          }

          // ✅ Emit agent thinking for each active field
          if (item.status !== 'complete') {
            const thinking = this.synthesizeThinking(milestones, reasoningSteps, field);
            if (thinking) {
              this.agentThinking$.next(thinking);
            }
          }
        });

        this.extractionProgress$.next(current);

        const allComplete = current.length > 0 && current.every(p => p.status === 'complete');
        if (allComplete) {
          this.agentThinking$.next({
            agentType: 'Extractor',
            currentTask: '✅ All questions completed.',
            reasoning: 'Processing finished.',
            confidence: 1.0,
            currentField: '',
            sourceSection: '',
            status: 'complete'
          });
          this.isProcessing$.next(false);
          this.stopPolling();
        } else {
          this.isProcessing$.next(true);
        }
      });
  }

  stopProcessing(): void {
    this.isProcessing$.next(false);
    this.agentThinking$.next(null);
    this.extractionProgress$.next([]);
    this.stopPolling();
  }

  private stopPolling(): void {
    if (this.pollSub) {
      this.pollSub.unsubscribe();
      this.pollSub = undefined;
    }
  }

  private deriveStatus(milestones: string[], value: string): ExtractionProgress['status'] {
    const text = (milestones || []).join(' ').toLowerCase();
    if (text.includes('flag')) return 'flagged';
    if (text.includes('validat')) return value ? 'complete' : 'validating';
    if (text.includes('extract')) return 'extracting';
    if (text.includes('start')) return 'pending';
    if (text.includes('complete')) return 'complete';
    return value ? 'validating' : 'pending';
  }

  private estimateConfidence(value: string, validations?: string[]): number {
    if (!value) return 0.6;
    const vtext = (validations || []).join(' ').toLowerCase();
    if (vtext.includes('confidence') && vtext.includes('high')) return 0.9;
    if (value.toLowerCase().includes('unable') || value.toLowerCase().includes('sorry')) return 0.5;
    return 0.8;
  }

  private synthesizeThinking(
    milestones: Record<string, string[]>,
    reasoningSteps: Record<string, string[]>,
    field: string
  ): AgentThinking | null {
    const m = milestones[field] || [];
    const r = reasoningSteps[field] || [];
    const milestoneText = m[m.length - 1] || 'Processing';
    const reasoningText = r[r.length - 1] || 'Working...';

    const lower = milestoneText.toLowerCase();
    const status: AgentThinking['status'] =
      lower.includes('complete') || lower.includes('✅') ? 'complete' :
      lower.includes('validat') ? 'validating' :
      'extracting';

    const confidence = status === 'complete' ? 1.0 : status === 'validating' ? 0.85 : 0.7;
    const agentType: AgentThinking['agentType'] = lower.includes('validat') ? 'Validator' : 'Extractor';

    return {
      agentType,
      currentTask: `${milestoneText}: ${field}`,
      reasoning: reasoningText,
      confidence,
      currentField: field,
      sourceSection: '',
      status
    };
  }
}
