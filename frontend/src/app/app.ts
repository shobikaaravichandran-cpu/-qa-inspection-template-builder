
import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';

type ParameterType =
  | 'number'
  | 'range'
  | 'text'
  | 'alphanumeric'
  | 'boolean'
  | 'ok-no';

interface Parameter {
  _id?: string;
  name: string;
  description: string;
  checkingPart: string;
  checkingMethod: string;
  requirement: string;
  unit: string;
  parameterType: ParameterType;
  nominalValue: number | null;
  lowerTolerance: number | null;
  upperTolerance: number | null;
  warningThreshold: number | null;
  acceptanceCriteria: string;
  imageUrl: string;
  imageName: string;
  required: boolean;
}

interface Category {
  _id?: string;
  name: string;
  description: string;
  source: 'manual' | 'machine-master' | 'instrument-master';
  parameters: Parameter[];
}

interface PartDetails {
  partNumber: string;
  partName: string;
  partDescription: string;
  customer: string;
  drawingNumber: string;
  revision: string;
}

interface Template {
  _id: string;
  name: string;
  description?: string;
  templateCode: string;
  version: number;
  status: string;
  partDetails?: PartDetails;
  categories?: Category[];
  parameters?: any[];
}

interface MachineParameter {
  _id?: string;
  parameterName: string;
  description: string;
  unit: string;
  parameterType: ParameterType;
  requirement: string;
  acceptanceCriteria: string;
  sourceCategoryId?: string | null;
}

interface MachineCategory {
  _id?: string;
  categoryName: string;
  sourceTemplateId?: string | null;
  parameters: MachineParameter[];
}

interface Machine {
  _id: string;
  machineName: string;
  machineCode: string;
  description: string;
  categories: MachineCategory[];
  createdAt?: string;
  updatedAt?: string;
}

interface InstrumentParameter {
  _id?: string;
  parameterName: string;
  value: string;
  unit: string;
  description: string;
}

interface Instrument {
  _id: string;
  instrumentName: 'Screw Gauge' | 'Vernier Caliper';
  description: string;
  measurementRange: string;
  leastCount: string;
  measuredDimensions: string[];
  unit: string;
  parameters: InstrumentParameter[];
  status: 'active' | 'inactive';
  createdAt?: string;
  updatedAt?: string;
}

interface AuthResponse {
  message?: string;
  token?: string;
  user?: { username: string; role: string };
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
  private readonly machineUrl = 'http://127.0.0.1:5000/api/machines';
  private readonly instrumentUrl = 'http://127.0.0.1:5000/api/instruments';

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

  templateName = '';
  templateCode = '';
  templateDescription = '';

  partDetails: PartDetails = this.emptyPartDetails();
  categories: Category[] = [this.newCategory()];

  selectedInspectionTemplate = signal<Template | null>(null);
  inspectionValues: Record<string, number | null> = {};
  inspectionRemarks: Record<string, string> = {};
  inspectionNotes = '';
  inspectionSubmitting = signal(false);
  inspectionMessage = signal('');
  inspectionSuccess = signal(false);

  // MACHINE TYPE MASTER

  machines = signal<Machine[]>([]);
  machinesLoading = signal(false);
  machineMessage = signal('');
  machineSuccess = signal(false);

  showMachineForm = signal(false);
  creatingMachine = signal(false);
  deletingMachineId = signal('');
  editingMachineId = signal('');

  machineName = '';
  machineCode = '';
  machineDescription = '';

  machineCategories: MachineCategory[] = [
    this.newMachineCategory()
  ];

  // INSTRUMENT MASTER

  instruments = signal<Instrument[]>([]);
  instrumentsLoading = signal(false);
  instrumentMessage = signal('');
  instrumentSuccess = signal(false);

  showInstrumentForm = signal(false);
  creatingInstrument = signal(false);
  deletingInstrumentId = signal('');
  editingInstrumentId = signal('');

  instrumentName: 'Screw Gauge' | 'Vernier Caliper' = 'Screw Gauge';
  instrumentDescription = '';
  instrumentMeasurementRange = '';
  instrumentLeastCount = '';
  instrumentUnit = 'mm';
  instrumentMeasuredDimensions: string[] = [''];

  instrumentParameters: InstrumentParameter[] = [
    this.newInstrumentParameter()
  ];

  instrumentStatus: 'active' | 'inactive' = 'active';

  constructor(private http: HttpClient) {
    if (this.isDashboard()) {
      this.loadTemplates();
      this.loadMachines();
      this.loadInstruments();
    }
  }

  // COMMON METHODS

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

  // LOGIN AND REGISTRATION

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
        this.loadMachines();
        this.loadInstruments();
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

  logout(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    localStorage.removeItem('role');

    this.isDashboard.set(false);
    this.templates.set([]);
    this.machines.set([]);
    this.instruments.set([]);
    this.selectedInspectionTemplate.set(null);

    this.username = '';
    this.password = '';
  }

  // PART MASTER TEMPLATE

  private emptyPartDetails(): PartDetails {
    return {
      partNumber: '',
      partName: '',
      partDescription: '',
      customer: '',
      drawingNumber: '',
      revision: ''
    };
  }

  private newParameter(): Parameter {
    return {
      name: '',
      description: '',
      checkingPart: '',
      checkingMethod: '',
      requirement: '',
      unit: 'mm',
      parameterType: 'number',
      nominalValue: 100,
      lowerTolerance: 1,
      upperTolerance: 1,
      warningThreshold: 80,
      acceptanceCriteria: '',
      imageUrl: '',
      imageName: '',
      required: true
    };
  }

  private newCategory(): Category {
    return {
      name: '',
      description: '',
      source: 'manual',
      parameters: [this.newParameter()]
    };
  }

  loadTemplates(): void {
    this.templatesLoading.set(true);

    this.http.get<Template[] | {
      templates?: Template[];
      data?: Template[];
    }>(
      this.templateUrl,
      { headers: this.getHeaders() }
    ).subscribe({
      next: response => {
        const list = Array.isArray(response)
          ? response
          : (response.templates || response.data || []);

        this.templates.set(list);
        this.templatesLoading.set(false);
      },
      error: error => {
        this.templatesLoading.set(false);
        this.showMessage(
          error.error?.message || 'Could not load templates.',
          false
        );
      }
    });
  }

  addCategory(): void {
    this.categories.push(this.newCategory());
  }

  removeCategory(index: number): void {
    if (this.categories.length === 1) {
      this.showMessage('At least one category is required.', false);
      return;
    }

    this.categories.splice(index, 1);
  }

  addParameter(categoryIndex: number): void {
    this.categories[categoryIndex].parameters.push(this.newParameter());
  }

  removeParameter(categoryIndex: number, parameterIndex: number): void {
    if (this.categories[categoryIndex].parameters.length === 1) {
      this.showMessage(
        'Each category must have at least one parameter.',
        false
      );
      return;
    }

    this.categories[categoryIndex].parameters.splice(parameterIndex, 1);
  }

  onParameterTypeChange(parameter: Parameter): void {
    if (
      parameter.parameterType !== 'number' &&
      parameter.parameterType !== 'range'
    ) {
      parameter.nominalValue = null;
      parameter.lowerTolerance = null;
      parameter.upperTolerance = null;
      parameter.warningThreshold = null;
    } else {
      parameter.nominalValue ??= 100;
      parameter.lowerTolerance ??= 1;
      parameter.upperTolerance ??= 1;
      parameter.warningThreshold ??= 80;
    }
  }

  createTemplate(): void {
    if (this.editingTemplateId()) {
      this.updateTemplate();
      return;
    }

    if (this.getStoredRole() !== 'admin') {
      this.showMessage('Only admins can create templates.', false);
      return;
    }

    if (!this.validateTemplate()) {
      return;
    }

    this.creatingTemplate.set(true);

    this.http.post(
      this.templateUrl,
      this.getTemplatePayload(),
      { headers: this.getHeaders() }
    ).subscribe({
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
          error.error?.message || 'Could not create template.',
          false
        );
      }
    });
  }

  editTemplate(template: Template): void {
    if (
      this.getStoredRole() !== 'admin' ||
      template.status !== 'draft'
    ) {
      this.showMessage('Only admins can edit draft templates.', false);
      return;
    }

    this.templateName = template.name || '';
    this.templateCode = template.templateCode || '';
    this.templateDescription = template.description || '';

    this.partDetails = {
      ...this.emptyPartDetails(),
      ...(template.partDetails || {})
    };

    if (template.categories?.length) {
      this.categories = template.categories.map(category => ({
        _id: category._id,
        name: category.name || '',
        description: category.description || '',
        source: category.source || 'manual',
        parameters: (category.parameters || []).map(parameter => ({
          ...this.newParameter(),
          ...parameter,
          nominalValue: parameter.nominalValue ?? null,
          lowerTolerance: parameter.lowerTolerance ?? null,
          upperTolerance: parameter.upperTolerance ?? null,
          warningThreshold: parameter.warningThreshold ?? null
        }))
      }));
    } else if (template.parameters?.length) {
      this.categories = [{
        name: 'General',
        description: '',
        source: 'manual',
        parameters: template.parameters.map(parameter => ({
          ...this.newParameter(),
          ...parameter
        }))
      }];
    } else {
      this.categories = [this.newCategory()];
    }

    this.editingTemplateId.set(template._id);
    this.showCreateForm.set(true);
    this.templateMessage.set('');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private updateTemplate(): void {
    if (!this.validateTemplate()) {
      return;
    }

    const id = this.editingTemplateId();

    if (!id) {
      return;
    }

    this.creatingTemplate.set(true);

    this.http.put(
      `${this.templateUrl}/${id}`,
      this.getTemplatePayload(),
      { headers: this.getHeaders() }
    ).subscribe({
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
          error.error?.message || 'Could not update draft.',
          false
        );
      }
    });
  }

  publishTemplate(template: Template): void {
    if (
      this.getStoredRole() !== 'admin' ||
      template.status !== 'draft'
    ) {
      return;
    }

    if (!window.confirm(`Publish "${template.name}"?`)) {
      return;
    }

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
          error.error?.message || 'Could not publish template.',
          false
        );
      }
    });
  }

  deleteTemplate(template: Template): void {
    if (
      this.getStoredRole() !== 'admin' ||
      template.status !== 'draft'
    ) {
      return;
    }

    if (!window.confirm(
      `Delete draft "${template.name}"? This cannot be undone.`
    )) {
      return;
    }

    this.deletingId.set(template._id);

    this.http.delete(
      `${this.templateUrl}/${template._id}`,
      { headers: this.getHeaders() }
    ).subscribe({
      next: () => {
        this.deletingId.set('');
        this.showMessage('Draft deleted successfully.', true);
        this.loadTemplates();
      },
      error: error => {
        this.deletingId.set('');
        this.showMessage(
          error.error?.message || 'Could not delete draft.',
          false
        );
      }
    });
  }

  private validateTemplate(): boolean {
    if (!this.templateName.trim() || !this.templateCode.trim()) {
      this.showMessage('Enter the template name and code.', false);
      return false;
    }

    if (
      !this.partDetails.partNumber.trim() ||
      !this.partDetails.partName.trim()
    ) {
      this.showMessage(
        'Part number and part name are required.',
        false
      );
      return false;
    }

    if (!this.categories.length) {
      this.showMessage('Add at least one category.', false);
      return false;
    }

    for (let ci = 0; ci < this.categories.length; ci++) {
      const category = this.categories[ci];

      if (!category.name.trim() || !category.parameters.length) {
        this.showMessage(
          `Complete category ${ci + 1} and add a parameter.`,
          false
        );
        return false;
      }

      for (const parameter of category.parameters) {
        if (!parameter.name.trim()) {
          this.showMessage(
            `Enter a parameter name in ${category.name}.`,
            false
          );
          return false;
        }

        if (
          parameter.parameterType === 'number' ||
          parameter.parameterType === 'range'
        ) {
          if (
            parameter.nominalValue === null ||
            parameter.lowerTolerance === null ||
            parameter.upperTolerance === null ||
            parameter.warningThreshold === null
          ) {
            this.showMessage(
              `Complete numeric limits for ${parameter.name}.`,
              false
            );
            return false;
          }

          if (
            parameter.lowerTolerance < 0 ||
            parameter.upperTolerance < 0 ||
            parameter.warningThreshold < 0 ||
            parameter.warningThreshold > 100
          ) {
            this.showMessage(
              `Check tolerance and warning threshold values for ${parameter.name}.`,
              false
            );
            return false;
          }
        }
      }
    }

    return true;
  }

  private getTemplatePayload(): any {
    return {
      name: this.templateName.trim(),
      templateCode: this.templateCode.trim(),
      description: this.templateDescription.trim(),
      partDetails: { ...this.partDetails },
      categories: this.categories.map(category => ({
        _id: category._id,
        name: category.name.trim(),
        description: category.description.trim(),
        source: category.source,
        parameters: category.parameters.map(parameter => ({
          ...parameter,
          name: parameter.name.trim(),
          description: parameter.description.trim(),
          checkingPart: parameter.checkingPart.trim(),
          checkingMethod: parameter.checkingMethod.trim(),
          requirement: parameter.requirement.trim(),
          acceptanceCriteria: parameter.acceptanceCriteria.trim()
        }))
      })),
      parameters: []
    };
  }

  private resetTemplateForm(): void {
    this.templateName = '';
    this.templateCode = '';
    this.templateDescription = '';
    this.partDetails = this.emptyPartDetails();
    this.categories = [this.newCategory()];
    this.editingTemplateId.set('');
  }

  cancelTemplateForm(): void {
    this.resetTemplateForm();
    this.showCreateForm.set(false);
    this.templateMessage.set('');
  }

  showMessage(message: string, success: boolean): void {
    this.templateMessage.set(message);
    this.templateSuccess.set(success);
  }

  // INSPECTION

  openInspection(template: Template): void {
    this.selectedInspectionTemplate.set(template);
    this.inspectionValues = {};
    this.inspectionRemarks = {};
    this.inspectionNotes = '';
    this.inspectionMessage.set('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  closeInspection(): void {
    this.selectedInspectionTemplate.set(null);
  }

  submitInspection(): void {
    const template = this.selectedInspectionTemplate();

    if (!template) {
      return;
    }

    const parameters = template.parameters || [];

    if (!parameters.length) {
      this.inspectionMessage.set(
        'Inspection entry for category-based templates will be added in the next stage.'
      );
      this.inspectionSuccess.set(false);
      return;
    }

    const measurements = parameters.map(parameter => ({
      parameterId: parameter._id,
      parameterName: parameter.name,
      actualValue: this.inspectionValues[parameter._id] ?? null,
      remarks: this.inspectionRemarks[parameter._id] || ''
    }));

    this.inspectionSubmitting.set(true);

    this.http.post(
      this.inspectionUrl,
      {
        templateId: template._id,
        measurements,
        notes: this.inspectionNotes,
        inspectionType: 'setup'
      },
      { headers: this.getHeaders() }
    ).subscribe({
      next: () => {
        this.inspectionSubmitting.set(false);
        this.inspectionSuccess.set(true);
        this.inspectionMessage.set('Inspection submitted successfully.');
      },
      error: error => {
        this.inspectionSubmitting.set(false);
        this.inspectionSuccess.set(false);
        this.inspectionMessage.set(
          error.error?.message || 'Could not submit inspection.'
        );
      }
    });
  }

  // MACHINE TYPE MASTER

  private newMachineParameter(): MachineParameter {
    return {
      parameterName: '',
      description: '',
      unit: 'mm',
      parameterType: 'number',
      requirement: '',
      acceptanceCriteria: ''
    };
  }

  private newMachineCategory(): MachineCategory {
    return {
      categoryName: '',
      sourceTemplateId: null,
      parameters: [this.newMachineParameter()]
    };
  }

  loadMachines(): void {
    this.machinesLoading.set(true);
    this.machineMessage.set('');

    this.http.get<Machine[] | {
      machines?: Machine[];
      data?: Machine[];
    }>(
      this.machineUrl,
      { headers: this.getHeaders() }
    ).subscribe({
      next: response => {
        const list = Array.isArray(response)
          ? response
          : (response.machines || response.data || []);

        this.machines.set(list);
        this.machinesLoading.set(false);
      },
      error: error => {
        this.machinesLoading.set(false);
        this.machineSuccess.set(false);
        this.machineMessage.set(
          error.error?.message || 'Could not load machines.'
        );
      }
    });
  }

  addMachineCategory(): void {
    this.machineCategories.push(this.newMachineCategory());
  }

  removeMachineCategory(index: number): void {
    if (this.machineCategories.length === 1) {
      this.setMachineMessage(
        'At least one machine category is required.',
        false
      );
      return;
    }

    this.machineCategories.splice(index, 1);
  }

  addMachineParameter(categoryIndex: number): void {
    this.machineCategories[categoryIndex].parameters.push(
      this.newMachineParameter()
    );
  }

  removeMachineParameter(
    categoryIndex: number,
    parameterIndex: number
  ): void {
    const parameters =
      this.machineCategories[categoryIndex].parameters;

    if (parameters.length === 1) {
      this.setMachineMessage(
        'Each machine category must have at least one parameter.',
        false
      );
      return;
    }

    parameters.splice(parameterIndex, 1);
  }

  createMachine(): void {
    if (this.getStoredRole() !== 'admin') {
      this.setMachineMessage(
        'Only admins can create machine types.',
        false
      );
      return;
    }

    if (this.editingMachineId()) {
      this.updateMachine();
      return;
    }

    if (!this.validateMachine()) {
      return;
    }

    this.creatingMachine.set(true);
    this.machineMessage.set('');

    this.http.post(
      this.machineUrl,
      this.getMachinePayload(),
      { headers: this.getHeaders() }
    ).subscribe({
      next: () => {
        this.creatingMachine.set(false);
        this.setMachineMessage(
          'Machine type created successfully.',
          true
        );
        this.resetMachineForm();
        this.showMachineForm.set(false);
        this.loadMachines();
      },
      error: error => {
        this.creatingMachine.set(false);
        this.setMachineMessage(
          error.error?.message || 'Could not create machine type.',
          false
        );
      }
    });
  }

  editMachine(machine: Machine): void {
    if (this.getStoredRole() !== 'admin') {
      this.setMachineMessage(
        'Only admins can edit machine types.',
        false
      );
      return;
    }

    this.machineName = machine.machineName || '';
    this.machineCode = machine.machineCode || '';
    this.machineDescription = machine.description || '';

    this.machineCategories = (machine.categories || []).map(category => ({
      _id: category._id,
      categoryName: category.categoryName || '',
      sourceTemplateId: category.sourceTemplateId || null,
      parameters: (category.parameters || []).map(parameter => ({
        ...parameter
      }))
    }));

    if (!this.machineCategories.length) {
      this.machineCategories = [this.newMachineCategory()];
    }

    this.editingMachineId.set(machine._id);
    this.showMachineForm.set(true);
    this.machineMessage.set('');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private updateMachine(): void {
    if (!this.validateMachine()) {
      return;
    }

    const id = this.editingMachineId();

    if (!id) {
      return;
    }

    this.creatingMachine.set(true);

    this.http.put(
      `${this.machineUrl}/${id}`,
      this.getMachinePayload(),
      { headers: this.getHeaders() }
    ).subscribe({
      next: () => {
        this.creatingMachine.set(false);
        this.setMachineMessage(
          'Machine type updated successfully.',
          true
        );
        this.resetMachineForm();
        this.showMachineForm.set(false);
        this.loadMachines();
      },
      error: error => {
        this.creatingMachine.set(false);
        this.setMachineMessage(
          error.error?.message || 'Could not update machine type.',
          false
        );
      }
    });
  }

  deleteMachine(machine: Machine): void {
    if (this.getStoredRole() !== 'admin') {
      this.setMachineMessage(
        'Only admins can delete machine types.',
        false
      );
      return;
    }

    if (!window.confirm(
      `Delete machine type "${machine.machineName}"? This cannot be undone.`
    )) {
      return;
    }

    this.deletingMachineId.set(machine._id);

    this.http.delete(
      `${this.machineUrl}/${machine._id}`,
      { headers: this.getHeaders() }
    ).subscribe({
      next: () => {
        this.deletingMachineId.set('');
        this.setMachineMessage(
          'Machine type deleted successfully.',
          true
        );
        this.loadMachines();
      },
      error: error => {
        this.deletingMachineId.set('');
        this.setMachineMessage(
          error.error?.message || 'Could not delete machine type.',
          false
        );
      }
    });
  }

  private validateMachine(): boolean {
    if (!this.machineName.trim() || !this.machineCode.trim()) {
      this.setMachineMessage(
        'Enter the machine name and machine code.',
        false
      );
      return false;
    }

    if (!this.machineCategories.length) {
      this.setMachineMessage(
        'Add at least one machine category.',
        false
      );
      return false;
    }

    for (let ci = 0; ci < this.machineCategories.length; ci++) {
      const category = this.machineCategories[ci];

      if (!category.categoryName.trim() || !category.parameters.length) {
        this.setMachineMessage(
          `Complete machine category ${ci + 1} and add a parameter.`,
          false
        );
        return false;
      }

      for (const parameter of category.parameters) {
        if (!parameter.parameterName.trim()) {
          this.setMachineMessage(
            `Enter a parameter name in ${category.categoryName}.`,
            false
          );
          return false;
        }
      }
    }

    return true;
  }

  getMachineParameterCount(machine: Machine): number {
    return (machine.categories || []).reduce(
      (total, category) =>
        total + (category.parameters || []).length,
      0
    );
  }

  private getMachinePayload(): any {
    return {
      machineName: this.machineName.trim(),
      machineCode: this.machineCode.trim(),
      description: this.machineDescription.trim(),
      categories: this.machineCategories.map(category => ({
        _id: category._id,
        categoryName: category.categoryName.trim(),
        sourceTemplateId: category.sourceTemplateId || null,
        parameters: category.parameters.map(parameter => ({
          _id: parameter._id,
          parameterName: parameter.parameterName.trim(),
          description: parameter.description.trim(),
          unit: parameter.unit.trim(),
          parameterType: parameter.parameterType,
          requirement: parameter.requirement.trim(),
          acceptanceCriteria: parameter.acceptanceCriteria.trim(),
          sourceCategoryId: parameter.sourceCategoryId || null
        }))
      }))
    };
  }

  private resetMachineForm(): void {
    this.machineName = '';
    this.machineCode = '';
    this.machineDescription = '';
    this.machineCategories = [this.newMachineCategory()];
    this.editingMachineId.set('');
  }

  cancelMachineForm(): void {
    this.resetMachineForm();
    this.showMachineForm.set(false);
    this.machineMessage.set('');
  }

  setMachineMessage(message: string, success: boolean): void {
    this.machineMessage.set(message);
    this.machineSuccess.set(success);
  }

  // INSTRUMENT MASTER

  private newInstrumentParameter(): InstrumentParameter {
    return {
      parameterName: '',
      value: '',
      unit: '',
      description: ''
    };
  }

  loadInstruments(): void {
    this.instrumentsLoading.set(true);
    this.instrumentMessage.set('');

    this.http.get<Instrument[] | {
      instruments?: Instrument[];
      data?: Instrument[];
    }>(
      this.instrumentUrl,
      { headers: this.getHeaders() }
    ).subscribe({
      next: response => {
        const list = Array.isArray(response)
          ? response
          : (response.instruments || response.data || []);

        this.instruments.set(list);
        this.instrumentsLoading.set(false);
      },
      error: error => {
        this.instrumentsLoading.set(false);
        this.instrumentSuccess.set(false);
        this.instrumentMessage.set(
          error.error?.message || 'Could not load instruments.'
        );
      }
    });
  }

  addMeasuredDimension(): void {
    this.instrumentMeasuredDimensions.push('');
  }

  removeMeasuredDimension(index: number): void {
    if (this.instrumentMeasuredDimensions.length === 1) {
      this.setInstrumentMessage(
        'At least one measured dimension field is required.',
        false
      );
      return;
    }

    this.instrumentMeasuredDimensions.splice(index, 1);
  }

  addInstrumentParameter(): void {
    this.instrumentParameters.push(this.newInstrumentParameter());
  }

  removeInstrumentParameter(index: number): void {
    this.instrumentParameters.splice(index, 1);
  }

  createInstrument(): void {
    if (this.getStoredRole() !== 'admin') {
      this.setInstrumentMessage(
        'Only admins can manage instrument types.',
        false
      );
      return;
    }

    if (this.editingInstrumentId()) {
      this.updateInstrument();
      return;
    }

    if (!this.validateInstrument()) {
      return;
    }

    this.creatingInstrument.set(true);
    this.instrumentMessage.set('');

    this.http.post(
      this.instrumentUrl,
      this.getInstrumentPayload(),
      { headers: this.getHeaders() }
    ).subscribe({
      next: () => {
        this.creatingInstrument.set(false);
        this.setInstrumentMessage(
          'Instrument type created successfully.',
          true
        );
        this.resetInstrumentForm();
        this.showInstrumentForm.set(false);
        this.loadInstruments();
      },
      error: error => {
        this.creatingInstrument.set(false);
        this.setInstrumentMessage(
          error.error?.message || 'Could not create instrument type.',
          false
        );
      }
    });
  }

  editInstrument(instrument: Instrument): void {
    if (this.getStoredRole() !== 'admin') {
      this.setInstrumentMessage(
        'Only admins can edit instrument types.',
        false
      );
      return;
    }

    this.instrumentName = instrument.instrumentName;
    this.instrumentDescription = instrument.description || '';
    this.instrumentMeasurementRange = instrument.measurementRange || '';
    this.instrumentLeastCount = instrument.leastCount || '';
    this.instrumentUnit = instrument.unit || 'mm';
    this.instrumentStatus = instrument.status || 'active';

    this.instrumentMeasuredDimensions =
      instrument.measuredDimensions?.length
        ? [...instrument.measuredDimensions]
        : [''];

    this.instrumentParameters = instrument.parameters?.length
      ? instrument.parameters.map(parameter => ({
          ...parameter
        }))
      : [this.newInstrumentParameter()];

    this.editingInstrumentId.set(instrument._id);
    this.showInstrumentForm.set(true);
    this.instrumentMessage.set('');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private updateInstrument(): void {
    if (!this.validateInstrument()) {
      return;
    }

    const id = this.editingInstrumentId();

    if (!id) {
      return;
    }

    this.creatingInstrument.set(true);
    this.instrumentMessage.set('');

    this.http.put(
      `${this.instrumentUrl}/${id}`,
      this.getInstrumentPayload(),
      { headers: this.getHeaders() }
    ).subscribe({
      next: () => {
        this.creatingInstrument.set(false);
        this.setInstrumentMessage(
          'Instrument type updated successfully.',
          true
        );
        this.resetInstrumentForm();
        this.showInstrumentForm.set(false);
        this.loadInstruments();
      },
      error: error => {
        this.creatingInstrument.set(false);
        this.setInstrumentMessage(
          error.error?.message || 'Could not update instrument type.',
          false
        );
      }
    });
  }

  deleteInstrument(instrument: Instrument): void {
    if (this.getStoredRole() !== 'admin') {
      this.setInstrumentMessage(
        'Only admins can delete instrument types.',
        false
      );
      return;
    }

    if (!window.confirm(
      `Delete "${instrument.instrumentName}"? This cannot be undone.`
    )) {
      return;
    }

    this.deletingInstrumentId.set(instrument._id);

    this.http.delete(
      `${this.instrumentUrl}/${instrument._id}`,
      { headers: this.getHeaders() }
    ).subscribe({
      next: () => {
        this.deletingInstrumentId.set('');
        this.setInstrumentMessage(
          'Instrument type deleted successfully.',
          true
        );
        this.loadInstruments();
      },
      error: error => {
        this.deletingInstrumentId.set('');
        this.setInstrumentMessage(
          error.error?.message || 'Could not delete instrument type.',
          false
        );
      }
    });
  }

  private validateInstrument(): boolean {
    if (!this.instrumentMeasurementRange.trim()) {
      this.setInstrumentMessage(
        'Enter the instrument measurement range.',
        false
      );
      return false;
    }

    if (!this.instrumentLeastCount.trim()) {
      this.setInstrumentMessage(
        'Enter the instrument least count.',
        false
      );
      return false;
    }

    const dimensions = this.instrumentMeasuredDimensions
      .map(dimension => dimension.trim())
      .filter(dimension => dimension.length > 0);

    if (!dimensions.length) {
      this.setInstrumentMessage(
        'Enter at least one measured dimension.',
        false
      );
      return false;
    }

    for (const parameter of this.instrumentParameters) {
      if (
        parameter.parameterName.trim() &&
        !parameter.value.trim()
      ) {
        this.setInstrumentMessage(
          `Enter a value for ${parameter.parameterName}.`,
          false
        );
        return false;
      }

      if (
        parameter.value.trim() &&
        !parameter.parameterName.trim()
      ) {
        this.setInstrumentMessage(
          'Enter a name for every additional parameter.',
          false
        );
        return false;
      }
    }

    return true;
  }

  private getInstrumentPayload(): any {
    return {
      instrumentName: this.instrumentName,
      description: this.instrumentDescription.trim(),
      measurementRange: this.instrumentMeasurementRange.trim(),
      leastCount: this.instrumentLeastCount.trim(),
      measuredDimensions: this.instrumentMeasuredDimensions
        .map(dimension => dimension.trim())
        .filter(dimension => dimension.length > 0),
      unit: this.instrumentUnit.trim() || 'mm',
      parameters: this.instrumentParameters
        .filter(parameter => parameter.parameterName.trim())
        .map(parameter => ({
          _id: parameter._id,
          parameterName: parameter.parameterName.trim(),
          value: parameter.value.trim(),
          unit: parameter.unit.trim(),
          description: parameter.description.trim()
        })),
      status: this.instrumentStatus
    };
  }

  getInstrumentParameterCount(instrument: Instrument): number {
    return (instrument.parameters || []).length;
  }

  private resetInstrumentForm(): void {
    this.instrumentName = 'Screw Gauge';
    this.instrumentDescription = '';
    this.instrumentMeasurementRange = '';
    this.instrumentLeastCount = '';
    this.instrumentUnit = 'mm';
    this.instrumentMeasuredDimensions = [''];
    this.instrumentParameters = [this.newInstrumentParameter()];
    this.instrumentStatus = 'active';
    this.editingInstrumentId.set('');
  }

  cancelInstrumentForm(): void {
    this.resetInstrumentForm();
    this.showInstrumentForm.set(false);
    this.instrumentMessage.set('');
  }

  setInstrumentMessage(message: string, success: boolean): void {
    this.instrumentMessage.set(message);
    this.instrumentSuccess.set(success);
  }
}
