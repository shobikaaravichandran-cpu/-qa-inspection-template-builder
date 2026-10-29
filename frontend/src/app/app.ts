
import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

interface AuthResponse {
  message: string;
  token?: string;
  user?: {
    username: string;
    role: string;
  };
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  username = '';
  password = '';
  selectedRole = 'client';

  isRegisterMode = false;

  loading = signal(false);
  loginMessage = signal('');
  loginSuccess = signal(false);

  private readonly apiUrl = 'http://127.0.0.1:5000/api/auth';

  constructor(private http: HttpClient) {}

  toggleMode(): void {
    if (this.loading()) return;

    this.isRegisterMode = !this.isRegisterMode;
    this.loginMessage.set('');
    this.loginSuccess.set(false);
    this.password = '';
    this.selectedRole = 'client';
  }

  submit(): void {
    if (this.loading()) return;

    const username = this.username.trim();

    if (!username || !this.password) {
      this.loginSuccess.set(false);
      this.loginMessage.set('Enter your username and password.');
      return;
    }

    if (this.isRegisterMode && this.password.length < 8) {
      this.loginSuccess.set(false);
      this.loginMessage.set('Password must contain at least 8 characters.');
      return;
    }

    this.loading.set(true);
    this.loginMessage.set('');
    this.loginSuccess.set(false);

    if (this.isRegisterMode) {
      this.register(username);
    } else {
      this.login(username);
    }
  }

  private register(username: string): void {
    this.http.post<AuthResponse>(`${this.apiUrl}/register`, {
      username,
      password: this.password,
      role: this.selectedRole
    }).subscribe({
      next: (response) => {
        this.loading.set(false);
        this.loginSuccess.set(true);
        this.loginMessage.set(
          response.message || 'Account created. You can now sign in.'
        );

        this.isRegisterMode = false;
        this.password = '';
        this.selectedRole = 'client';
      },
      error: (error) => {
        this.loading.set(false);
        this.loginSuccess.set(false);
        this.loginMessage.set(
          error.error?.message || 'Registration failed. Please try again.'
        );
      }
    });
  }

  private login(username: string): void {
    this.http.post<AuthResponse>(`${this.apiUrl}/login`, {
      username,
      password: this.password
    }).subscribe({
      next: (response) => {
        this.loading.set(false);

        if (!response.token || !response.user) {
          this.loginSuccess.set(false);
          this.loginMessage.set('Unexpected response from the server.');
          return;
        }

        localStorage.setItem('token', response.token);
        localStorage.setItem('username', response.user.username);
        localStorage.setItem('role', response.user.role);

        this.loginSuccess.set(true);
        this.loginMessage.set(
          `Welcome, ${response.user.username}! You are signed in as ${response.user.role}.`
        );

        console.log('Login successful:', response.user.role);
      },
      error: (error) => {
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

    this.password = '';
    this.loginSuccess.set(false);
    this.loginMessage.set('You have signed out.');
  }
  getStoredRole(): string {
  return localStorage.getItem('role') || '';
}
}

