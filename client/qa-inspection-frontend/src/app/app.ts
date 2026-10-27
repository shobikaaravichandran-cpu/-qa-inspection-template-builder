
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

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
  role = 'admin';

  loading = false;
  loginMessage = '';
  loginSuccess = false;

  constructor(private http: HttpClient) {}

  login(): void {
    if (this.loading) return;

    if (!this.username.trim() || !this.password) {
      this.loginMessage = 'Please enter your username and password.';
      this.loginSuccess = false;
      return;
    }

    this.loading = true;
    this.loginMessage = '';
    this.loginSuccess = false;

    this.http.post<any>(
      'http://localhost:5000/api/auth/login',
      {
        username: this.username.trim(),
        password: this.password
      }
    ).subscribe({
      next: (response) => {
        this.loading = false;

        if (!response?.token || !response?.user) {
          this.loginMessage = 'The server returned an unexpected response.';
          return;
        }

        localStorage.setItem('token', response.token);
        localStorage.setItem('username', response.user.username);
        localStorage.setItem('role', response.user.role);

        this.loginSuccess = true;
        this.loginMessage = 'Login successful! Welcome back.';
        console.log('Login successful for:', response.user.username);
      },

      error: (error) => {
        this.loading = false;
        this.loginSuccess = false;

        if (error.status === 401) {
          this.loginMessage = 'Invalid username or password.';
        } else if (error.status === 0) {
          this.loginMessage = 'Cannot reach the server. Check that the backend is running.';
        } else {
          this.loginMessage =
            error.error?.message || 'Login failed. Please try again.';
        }

        console.error('Login request failed:', error.status, error.error);
      }
    });
  }
}
