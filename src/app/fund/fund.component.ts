import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-fund',
  imports: [RouterOutlet, CommonModule],
  templateUrl: './fund.component.html',
  styleUrl: './fund.component.css'
})
export class FundComponent {
  protected readonly title = signal('fund');
}
