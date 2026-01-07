import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-drhp',
  imports: [RouterOutlet, CommonModule],
  templateUrl: './drhp.component.html',
  styleUrl: './drhp.component.css'
})
export class DrhpComponent {
  protected readonly title = signal('dhrp');
}
