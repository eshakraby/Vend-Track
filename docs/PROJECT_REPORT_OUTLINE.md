# University CSE Final-Year Project Report Outline — Vend-Track

## Chapter 1: Introduction
1.1 Background & Problem Statement (Manual vending inventory tracking & lack of centralized sales visibility)  
1.2 Project Objectives  
1.3 Scope & Limitations (Simulated payment & machine monitoring vs. physical IoT hardware)  

## Chapter 2: Literature Review / Existing Systems
2.1 Overview of Vending Operations Management  
2.2 Limitations of Manual Recordkeeping  
2.3 Advantages of Web-Based Centralized Management  

## Chapter 3: System Analysis & Requirements
3.1 Functional Requirements (Auth, Dashboard, Machines, Products, Inventory, Transactions, Monitoring, Reports, Settings)  
3.2 Non-Functional Requirements (Security, Data Integrity, Atomicity, Responsiveness)  
3.3 Technology Stack Justification (React + Vite, Express.js, SQLite, JWT, bcrypt)  

## Chapter 4: System Design & Architecture
4.1 Three-Tier Architecture Diagram (React SPA → Express REST API → SQLite Relational DB)  
4.2 Database Design & ER Diagram (6 normalized tables, foreign keys, check constraints)  
4.3 Transaction & Inventory Consistency Design (Atomic DB transactions & idempotency keys)  
4.4 UI/UX Design Principles (SaaS dark sidebar, responsive cards, clear status badges)  

## Chapter 5: Implementation
5.1 Backend API & Middleware Implementation  
5.2 Database Seeding & Relational Queries  
5.3 Frontend Modules & Data Visualization (Recharts)  

## Chapter 6: Testing & Verification
6.1 Test Strategy (Automated API integration testing + manual UI verification)  
6.2 Test Cases & Results (Auth, CRUD, Negative Stock Guard, Insufficient Stock, Inactive Machine Blocking, Duplicate Prevention, Reports)  

## Chapter 7: Conclusion & Future Work
7.1 Summary of Achievements  
7.2 Future Enhancements (Real IoT MQTT telemetry, QR/Mobile gateway integration, role-based field technicians)  
