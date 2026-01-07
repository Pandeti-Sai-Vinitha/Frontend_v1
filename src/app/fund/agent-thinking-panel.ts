import { Component, OnInit, OnDestroy, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatIconModule } from '@angular/material/icon';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { MockAgentService } from './services/mock-agent-service';
import { AgentThinking } from './models/fund.model';

@Component({
  selector: 'app-agent-thinking-panel',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatChipsModule, MatProgressBarModule, MatIconModule],
  templateUrl: './agent-thinking-panel.html',
  styleUrls: ['./agent-thinking-panel.css']
})
export class AgentThinkingPanel implements OnInit, OnDestroy {
  agentThinking: AgentThinking | null = null;
  thinkingHistory: AgentThinking[] = [];

  /** ✅ Processing stages passed from parent */
  @Input() processingStages: { company: string; stage: string }[] = [];

  private destroy$ = new Subject<void>();

  constructor(private mockAgentService: MockAgentService) {}

  ngOnInit(): void {
    this.mockAgentService.getAgentThinking()
      .pipe(takeUntil(this.destroy$))
      .subscribe((thinking: AgentThinking | null) => {
        if (thinking) {
          this.agentThinking = thinking;

          const alreadyLogged = this.thinkingHistory.find(t => t.currentField === thinking.currentField);
          if (!alreadyLogged) {
            this.thinkingHistory.push(thinking);
          } else {
            const idx = this.thinkingHistory.indexOf(alreadyLogged);
            this.thinkingHistory[idx] = thinking;
          }
        }
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  getAgentIcon(thinking: AgentThinking): string {
    return thinking.agentType === 'Extractor' ? 'psychology' : 'verified_user';
  }

  getChipClass(status: string): string {
    switch (status) {
      case 'extracting': return 'chip-extracting';
      case 'validating': return 'chip-validating';
      case 'complete': return 'chip-complete';
      default: return 'chip-thinking';
    }
  }

  getConfidenceClass(confidence: number): string {
    if (confidence < 0.7) return 'low';
    if (confidence < 0.85) return 'medium';
    return 'high';
  }
}
