import { Routes } from '@angular/router';
import { LoginComponent } from './components/login/login.component';
import { DashboardComponent } from './components/dashboard/dashboard.component';
import { SalesComponent } from './components/sales/sales.component';
import { ClientsComponent } from './components/clients/clients.component';
import { ServicesComponent } from './components/services/services.component';
import { PaymentsComponent } from './components/payments/payments.component';
import { ReportsComponent } from './components/reports/reports.component';
import { PaymentsReportComponent } from './components/payments-report/payments-report.component';
import { SalesByClientReportComponent } from './components/sales-by-client-report/sales-by-client-report.component';
import { PaymentsByClientReportComponent } from './components/payments-by-client-report/payments-by-client-report.component';
import { SettingsComponent } from './components/settings/settings.component';
import { ServicePoliciesComponent } from './components/service-policies/service-policies.component';
import { DatabaseManagementComponent } from './components/database-management/database-management.component';
import { SuppliersComponent } from './components/suppliers/suppliers.component';
import { PurchasesComponent } from './components/purchases/purchases.component';
import { UtilityReportComponent } from './components/utility-report/utility-report.component';
import { QuotationsComponent } from './components/quotations/quotations.component';
import { ContpaqiProductsComponent } from './components/contpaqi-products/contpaqi-products.component';
import { ContpaqiLicensesComponent } from './components/contpaqi-licenses/contpaqi-licenses.component';
import { TaxCalculationComponent } from './components/tax-calculation/tax-calculation.component';
import { AccountStatementComponent } from './components/account-statement/account-statement.component';
import { AuthGuard } from './guards/auth.guard';

export const routes: Routes = [
    { path: 'login', component: LoginComponent },
    { path: '', redirectTo: '/dashboard', pathMatch: 'full' },
    { path: 'dashboard', component: DashboardComponent, canActivate: [AuthGuard] },
    { path: 'sales', component: SalesComponent, canActivate: [AuthGuard] },
    { path: 'quotations', component: QuotationsComponent, canActivate: [AuthGuard] },
    { path: 'clients', component: ClientsComponent, canActivate: [AuthGuard] },
    { path: 'suppliers', component: SuppliersComponent, canActivate: [AuthGuard] },
    { path: 'purchases', component: PurchasesComponent, canActivate: [AuthGuard] },
    { path: 'services', component: ServicesComponent, canActivate: [AuthGuard] },
    { path: 'payments', component: PaymentsComponent, canActivate: [AuthGuard] },
    { path: 'reports', component: ReportsComponent, canActivate: [AuthGuard] },
    { path: 'payments-report', component: PaymentsReportComponent, canActivate: [AuthGuard] },
    { path: 'sales-by-client-report', component: SalesByClientReportComponent, canActivate: [AuthGuard] },
    { path: 'payments-by-client-report', component: PaymentsByClientReportComponent, canActivate: [AuthGuard] },
    { path: 'account-statement', component: AccountStatementComponent, canActivate: [AuthGuard] },
    { path: 'tax-calculation', component: TaxCalculationComponent, canActivate: [AuthGuard] },
    { path: 'settings', component: SettingsComponent, canActivate: [AuthGuard] },
    { path: 'utility-report', component: UtilityReportComponent, canActivate: [AuthGuard] },
    { path: 'service-policies', component: ServicePoliciesComponent, canActivate: [AuthGuard] },
    { path: 'contpaqi-products', component: ContpaqiProductsComponent, canActivate: [AuthGuard] },
    { path: 'contpaqi-licenses', component: ContpaqiLicensesComponent, canActivate: [AuthGuard] },
    { path: 'database-management', component: DatabaseManagementComponent, canActivate: [AuthGuard] }
];
