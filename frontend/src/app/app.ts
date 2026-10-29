
import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';

interface InspectionParameter {
  _id?: string;
  name: string;
  description?: string;
  unit?: string;
  nominalValue: number;
  lowerTolerance: number;
  upperTolerance: number;
  warningThreshold: number;
  required: boolean;
}

interface Template {
  _id: string;
  name: string;
  description?: string;
  templateCode: string;
  version: number;
  status: string;
  parameters: InspectionParameter[];
}

interface AuthResponse {
  message?: string;
  token?: string;
  user?: { username: string; role: string };
}

interface TemplateResponse {
  templates?: Template[];
  data?: Template[];
}

interface Measurement {
  parameterId: string;
  actualValue: number;
  remarks: string;
}

interface InspectionResponse {
  message?: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  private readonly authUrl = 'http://127.0.0.1:5000/api/auth';
  private readonly templateUrl = 'http://127.0.0.1:5000/api/templates';
  private readonly inspectionUrl = 'http://127.0.0.1:5000/api/inspections';

  username = '';
  password = '';
  selectedRole = 'inspector';
  isRegisterMode = false;

  loading = signal(false);
  loginMessage = signal('');
  loginSuccess = signal(false);

  isDashboard = signal(!!localStorage.getItem('token'));
  templates = signal<Template[]>([]);
  templatesLoading = signal(false);
  templateMessage = signal('');
  templateSuccess = signal(false);
  showCreateForm = signal(false);
  creatingTemplate = signal(false);
  publishingId = signal('');
  deletingId = signal('');
  editingTemplateId = signal('');

  selectedInspectionTemplate = signal<Template | null>(null);
  inspectionValues: Record<string, number | null> = {};
  inspectionRemarks: Record<string, string> = {};
  inspectionNotes = '';
  inspectionSubmitting = signal(false);
  inspectionMessage = signal('');
  inspectionSuccess = signal(false);

  templateName = '';
  templateCode = '';
  templateDescription = '';

  parameterName = '';
  parameterDescription = '';
  parameterUnit = 'mm';
  nominalValue: number | null = 100;
  lowerTolerance: number | null = 1;
  upperTolerance: number | null = 1;
  warningThreshold: number | null = 80;
  parameterRequired = true;

  constructor(private http: HttpClient) {
    if (this.isDashboard()) {
      this.loadTemplates();
    }
  }

  private getHeaders(): HttpHeaders {
    return new HttpHeaders({
      Authorization: `Bearer ${localStorage.getItem('token') || ''}`
    });
  }

  getStoredRole(): string {
    return localStorage.getItem('role') || '';
  }

  getStoredUsername(): string {
    return localStorage.getItem('username') || '';
  }

  toggleMode(): void {
    this.isRegisterMode = !this.isRegisterMode;
    this.loginMessage.set('');
    this.loginSuccess.set(false);
  }

  submit(): void {
    if (!this.username.trim() || !this.password) {
      this.loginMessage.set('Please enter your username and password.');
      this.loginSuccess.set(false);
      return;
    }

    this.loading.set(true);
    this.loginMessage.set('');

    if (this.isRegisterMode) {
      this.http.post<AuthResponse>(`${this.authUrl}/register`, {
        username: this.username.trim(),
        password: this.password,
        role: this.selectedRole
      }).subscribe({
        next: response => {
          this.loading.set(false);
          this.loginSuccess.set(true);
          this.loginMessage.set(
            response.message || 'Registration submitted successfully.'
          );
          this.password = '';
        },
        error: error => {
          this.loading.set(false);
          this.loginSuccess.set(false);
          this.loginMessage.set(
            error.error?.message || 'Registration failed.'
          );
        }
      });
      return;
    }

    this.http.post<AuthResponse>(`${this.authUrl}/login`, {
      username: this.username.trim(),
      password: this.password
    }).subscribe({
      next: response => {
        this.loading.set(false);

        if (!response.token) {
          this.loginSuccess.set(false);
          this.loginMessage.set(
            response.message || 'No login token returned.'
          );
          return;
        }

        localStorage.setItem('token', response.token);
        localStorage.setItem(
          'username',
          response.user?.username || this.username.trim()
        );
        localStorage.setItem(
          'role',
          response.user?.role || this.selectedRole
        );

        this.password = '';
        this.loginMessage.set('');
        this.isDashboard.set(true);
        this.loadTemplates();
      },
      error: error => {
        this.loading.set(false);
        this.loginSuccess.set(false);
        this.loginMessage.set(
          error.error?.message || 'Login failed. Check your credentials.'
        );
      }
    });
  }

  loadTemplates(): void {
    this.templatesLoading.set(true);

    this.http.get<Template[] | TemplateResponse>(this.templateUrl, {
      headers: this.getHeaders()
    }).subscribe({
      next: response => {
        let items: Template[] = [];

        if (Array.isArray(response)) {
          items = response;
        } else if (response && Array.isArray(response.templates)) {
          items = response.templates;
        } else if (response && Array.isArray(response.data)) {
          items = response.data;
        }

        this.templates.set(items);
        this.templatesLoading.set(false);
      },
      error: error => {
        this.templatesLoading.set(false);
        this.templateSuccess.set(false);
        this.templateMessage.set(
          error.error?.message || 'Could not load templates.'
        );
      }
    });
  }

  createTemplate(): void {
    if (this.editingTemplateId()) {
      this.updateTemplate();
      return;
    }

    if (!this.validateTemplate()) return;

    if (this.getStoredRole() !== 'admin') {
      this.showMessage('Only admins can create templates.', false);
      return;
    }

    this.creatingTemplate.set(true);

    this.http.post(this.templateUrl, this.getTemplatePayload(), {
      headers: this.getHeaders()
    }).subscribe({
      next: () => {
        this.creatingTemplate.set(false);
        this.showMessage('Draft template created successfully.', true);
        this.resetTemplateForm();
        this.showCreateForm.set(false);
        this.loadTemplates();
      },
      error: error => {
        this.creatingTemplate.set(false);
        this.showMessage(
          error.error?.message || 'Could not create the template.',
          false
        );
      }
    });
  }

  editTemplate(template: Template): void {
    if (this.getStoredRole() !== 'admin' || template.status !== 'draft') {
      this.showMessage('Only admins can edit draft templates.', false);
      return;
    }

    const parameter = template.parameters?.[0];

    if (!parameter) {
      this.showMessage('This template has no parameter to edit.', false);
      return;
    }

    this.templateName = template.name;
    this.templateCode = template.templateCode;
    this.templateDescription = template.description || '';
    this.parameterName = parameter.name;
    this.parameterDescription = parameter.description || '';
    this.parameterUnit = parameter.unit || '';
    this.nominalValue = parameter.nominalValue;
    this.lowerTolerance = parameter.lowerTolerance;
    this.upperTolerance = parameter.upperTolerance;
    this.warningThreshold = parameter.warningThreshold;
    this.parameterRequired = parameter.required ?? true;

    this.editingTemplateId.set(template._id);
    this.showCreateForm.set(true);
    this.templateMessage.set('');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private updateTemplate(): void {
    if (!this.validateTemplate()) return;

    if (this.getStoredRole() !== 'admin') {
      this.showMessage('Only admins can edit templates.', false);
      return;
    }

    const id = this.editingTemplateId();
    if (!id) return;

    this.creatingTemplate.set(true);

    this.http.put(`${this.templateUrl}/${id}`, this.getTemplatePayload(), {
      headers: this.getHeaders()
    }).subscribe({
      next: () => {
        this.creatingTemplate.set(false);
        this.showMessage('Draft template updated successfully.', true);
        this.resetTemplateForm();
        this.showCreateForm.set(false);
        this.loadTemplates();
      },
      error: error => {
        this.creatingTemplate.set(false);
        this.showMessage(
          error.error?.message ||
          'Could not update the draft. Make sure it is still a draft.',
          false
        );
      }
    });
  }

  publishTemplate(template: Template): void {
    if (this.getStoredRole() !== 'admin' || template.status !== 'draft') {
      this.showMessage('Only admins can publish draft templates.', false);
      return;
    }

    if (!window.confirm(`Publish "${template.name}"?`)) return;

    this.publishingId.set(template._id);

    this.http.patch(
      `${this.templateUrl}/${template._id}/publish`,
      {},
      { headers: this.getHeaders() }
    ).subscribe({
      next: () => {
        this.publishingId.set('');
        this.showMessage('Template published successfully.', true);
        this.loadTemplates();
      },
      error: error => {
        this.publishingId.set('');
        this.showMessage(
          error.error?.message || 'Could not publish this template.',
          false
        );
      }
    });
  }

  deleteTemplate(template: Template): void {
    if (this.getStoredRole() !== 'admin' || template.status !== 'draft') {
      this.showMessage('Only admins can delete draft templates.', false);
      return;
    }

    if (!window.confirm(
      `Delete draft "${template.name}"? This cannot be undone.`
    )) return;

    this.deletingId.set(template._id);

    this.http.delete(`${this.templateUrl}/${template._id}`, {
      headers: this.getHeaders()
    }).subscribe({
      next: () => {
        this.deletingId.set('');
        this.showMessage('Draft deleted successfully.', true);
        this.loadTemplates();
      },
      error: error => {
        this.deletingId.set('');
        this.showMessage(
          error.error?.message || 'Could not delete this draft.',
          false
        );
      }
    });
  }

  openInspection(template: Template): void {
    if (this.getStoredRole() !== 'inspector') {
      this.showMessage('Only inspectors can submit inspections.', false);
      return;
    }

    if (template.status !== 'published') {
      this.showMessage('Only published templates can be inspected.', false);
      return;
    }

    if (!template.parameters?.length) {
      this.showMessage('This template has no inspection parameters.', false);
      return;
    }

    if (template.parameters.some(parameter => !parameter._id)) {
      this.showMessage(
        'A parameter is missing its ID. Check the template data returned by the backend.',
        false
      );
      return;
    }

    this.selectedInspectionTemplate.set(template);
    this.inspectionValues = {};
    this.inspectionRemarks = {};
    this.inspectionNotes = '';
    this.inspectionMessage.set('');
    this.inspectionSuccess.set(false);

    for (const parameter of template.parameters) {
      const id = parameter._id!;
      this.inspectionValues[id] = null;
      this.inspectionRemarks[id] = '';
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelInspection(): void {
    this.selectedInspectionTemplate.set(null);
    this.inspectionValues = {};
    this.inspectionRemarks = {};
    this.inspectionNotes = '';
    this.inspectionMessage.set('');
    this.inspectionSuccess.set(false);
  }

  submitInspection(): void {
    const template = this.selectedInspectionTemplate();

    if (!template || this.inspectionSubmitting()) return;

    const parameters = template.parameters || [];

    const invalid = parameters.some(parameter => {
      if (!parameter._id) return true;
      const value = this.inspectionValues[parameter._id];
      return value === null || value === undefined ||
        !Number.isFinite(Number(value));
    });

    if (invalid) {
      this.inspectionSuccess.set(false);
      this.inspectionMessage.set(
        'Enter a valid actual value for every inspection parameter.'
      );
      return;
    }

    const measurements: Measurement[] = parameters.map(parameter => ({
      parameterId: parameter._id!,
      actualValue: Number(this.inspectionValues[parameter._id!]),
      remarks: this.inspectionRemarks[parameter._id!] || ''
    }));

    this.inspectionSubmitting.set(true);
    this.inspectionMessage.set('');
    this.inspectionSuccess.set(false);

    this.http.post<InspectionResponse>(
      this.inspectionUrl,
      {
        templateId: template._id,
        measurements,
        notes: this.inspectionNotes
      },
      { headers: this.getHeaders() }
    ).subscribe({
      next: response => {
        this.inspectionSubmitting.set(false);
        this.inspectionSuccess.set(true);
        this.inspectionMessage.set(
          response.message || 'Inspection submitted successfully.'
        );
        this.selectedInspectionTemplate.set(null);
        this.inspectionValues = {};
        this.inspectionRemarks = {};
        this.inspectionNotes = '';
        this.loadTemplates();
      },
      error: error => {
        this.inspectionSubmitting.set(false);
        this.inspectionSuccess.set(false);
        this.inspectionMessage.set(
          error.error?.message || 'Could not submit the inspection.'
        );
      }
    });
  }

  private validateTemplate(): boolean {
    if (
      !this.templateName.trim() ||
      !this.templateCode.trim() ||
      !this.parameterName.trim() ||
      this.nominalValue === null ||
      this.lowerTolerance === null ||
      this.upperTolerance === null ||
      this.warningThreshold === null
    ) {
      this.showMessage('Please complete all required fields.', false);
      return false;
    }

    if (
      this.lowerTolerance < 0 ||
      this.upperTolerance < 0 ||
      this.warningThreshold < 0 ||
      this.warningThreshold > 100
    ) {
      this.showMessage(
        'Tolerances must be non-negative. Warning threshold must be 0–100.',
        false
      );
      return false;
    }

    return true;
  }

  private getTemplatePayload() {
    return {
      name: this.templateName.trim(),
      templateCode: this.templateCode.trim(),
      description: this.templateDescription.trim(),
      parameters: [{
        name: this.parameterName.trim(),
        description: this.parameterDescription.trim(),
        unit: this.parameterUnit.trim(),
        nominalValue: this.nominalValue,
        lowerTolerance: this.lowerTolerance,
        upperTolerance: this.upperTolerance,
        warningThreshold: this.warningThreshold,
        required: this.parameterRequired
      }]
    };
  }

  cancelEdit(): void {
    this.resetTemplateForm();
    this.showCreateForm.set(false);
    this.templateMessage.set('');
  }

  resetTemplateForm(): void {
    this.editingTemplateId.set('');
    this.templateName = '';
    this.templateCode = '';
    this.templateDescription = '';
    this.parameterName = '';
    this.parameterDescription = '';
    this.parameterUnit = 'mm';
    this.nominalValue = 100;
    this.lowerTolerance = 1;
    this.upperTolerance = 1;
    this.warningThreshold = 80;
    this.parameterRequired = true;
  }

  private showMessage(message: string, success: boolean): void {
    this.templateMessage.set(message);
    this.templateSuccess.set(success);
  }

  logout(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    localStorage.removeItem('role');

    this.isDashboard.set(false);
    this.templates.set([]);
    this.username = '';
    this.password = '';
    this.loginMessage.set('');
    this.templateMessage.set('');
    this.isRegisterMode = false;
    this.showCreateForm.set(false);
    this.cancelInspection();
    this.resetTemplateForm();
  }
}

