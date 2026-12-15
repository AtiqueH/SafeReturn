# 🛡️ SafeReturn
### A Missing Person Reporting & Management System

**SafeReturn** is a desktop-based application designed to help people report missing-person cases, browse public reports, and support the organized management of missing-person information.

Our goal is to provide a simple, accessible, and organized platform where users can submit reports while authorized moderators and administrators help maintain the platform.

---

## 📌 Project Overview

SafeReturn is developed as a collaborative software engineering project. It focuses on making missing-person information easier to submit, access, and manage through a centralized system.

## ✨ Key Features

- **User Authentication:** Secure user registration and login.
- **Missing Person Reports:** Submit and manage missing-person reports.
- **Public Report Directory:** Browse publicly available reports.
- **Report Management:** Monitor and update report information.
- **Role-Based Access:** Different permissions for users, moderators, and administrators.
- **Private Information Protection:** Keep sensitive contact information accessible only to authorized people.
- **Desktop Experience:** Built as a desktop application.

## 👥 User Roles

| Role | Responsibilities |
|---|---|
| User | Register, log in, submit reports, and view public reports. |
| Moderator | Monitor reports, manage report visibility, and update report status. |
| Admin | Manage users, roles, permissions, and platform activities. |

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| Electron.js | Desktop application framework |
| HTML5 | Application structure |
| CSS3 | User interface design |
| JavaScript | Application functionality |
| Supabase | Backend services, authentication, and database |
| PostgreSQL | Relational database |
| Git & GitHub | Version control and team collaboration |

## 🗂️ Project Structure

```text
SafeReturn/
│
├── desktop/
│   ├── main.js
│   └── preload.js
│
├── src/
│   ├── index.html
│   ├── style.css
│   └── app.js
│
├── supabase/
│   └── schema.sql
│
├── package.json
├── README.md
└── .gitignore
```

*The project structure may be updated as development progresses.*

## 🚀 Getting Started

### Prerequisites

- Node.js and npm
- Git
- A Supabase account
- Visual Studio Code (recommended)

### Installation

1. Clone the repository:

```bash
git clone https://github.com/AtiqueH/SafeReturn.git
```

2. Navigate to the project directory:

```bash
cd SafeReturn
```

3. Install the project dependencies:

```bash
npm install
```

4. Configure the required Supabase environment variables according to the project configuration.

5. Run the application using the development command defined in `package.json`.

## 🔐 Security & Privacy

- User authentication is handled through Supabase.
- Row Level Security (RLS) protects database records.
- Private contact information is separated from public reports.
- Role-based permissions control access to administrative features.
- Secret keys and sensitive credentials must never be committed to GitHub.

**Important:** SafeReturn is an information management platform. Submitting a report through this application does not constitute filing an official police report or General Diary (GD).

## 👨‍💻 Development Team

Developed collaboratively by a team of four members.

| Member | Responsibility |
|---|---|
| Member 1 | Electron Setup |
| Member 2 | User Interface Design |
| Member 3 | Database & Authentication |
| Member 4 | Application Logic |

## 🌿 GitHub Workflow

We use GitHub for collaborative development.

- Each member works on a separate feature branch.
- Changes are pushed to the remote repository.
- Pull Requests are created for code review.
- Approved changes are merged into the `main` branch.

## 📄 Project Status

**Status:** Under Development

More features, improvements, and documentation will be added as development progresses.

---

<p align="center">
  <b>SafeReturn — Making Missing Person Information More Accessible.</b>
  <br>
  Built with teamwork, technology, and purpose.
</p>