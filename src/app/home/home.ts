import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';

@Component({
    selector: 'app-home',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './home.html',
    styleUrl: './home.css'
})
export class HomeComponent {
    showModal = false;
    documentName = '';
    selectedFile: File | null = null;

    constructor(private router: Router) { }

    navigateTo(type: 'drhp' | 'fund') {
        this.router.navigate([`/${type}`]);
    }

    toggleModal() {
        this.showModal = !this.showModal;
        if (!this.showModal) {
            this.resetForm();
        }
    }

    onFileSelected(event: any) {
        const file = event.target.files[0];
        if (file) {
            this.selectedFile = file;
        }
    }

    createDocument() {
        if (this.documentName && this.selectedFile) {
            console.log('Creating document:', this.documentName, 'with file:', this.selectedFile.name);
            // Here you would typically call a service to upload/create
            this.toggleModal();
        }
    }

    private resetForm() {
        this.documentName = '';
        this.selectedFile = null;
    }
}
