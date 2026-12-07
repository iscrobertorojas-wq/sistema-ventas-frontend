import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatTooltipModule } from '@angular/material/tooltip';
import * as XLSX from 'xlsx-js-style';

interface StatementPayment {
  id: number;
  date: string;
  amount: number;
  method: string;       // traducido: Efectivo / Cheque / Transferencia
  bank_account: string;
}

interface StatementSale {
  id: number;
  folio: string;
  type: string;         // Factura / Remisión
  date: string;
  total: number;
  paid: number;
  balance: number;
  status: string;       // Pagada / Parcialmente Pagada / Pendiente
  services: string;     // Descripción de los servicios vendidos
  payments: StatementPayment[];
  rowSpan: number;      // filas que ocupa la venta en la tabla
}

interface StatementClient {
  client_id: number;
  client_name: string;
  sales: StatementSale[];
  total: number;
  paid: number;
  balance: number;
  rowSpan: number;
}

@Component({
  selector: 'app-account-statement',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatChipsModule,
    MatDividerModule,
    MatAutocompleteModule,
    MatTooltipModule
  ],
  templateUrl: './account-statement.component.html',
  styleUrl: './account-statement.component.css'
})
export class AccountStatementComponent implements OnInit {
  // Datos crudos
  private sales: any[] = [];
  private paymentsBySale = new Map<number, StatementPayment[]>();

  // Resultado agrupado
  groups: StatementClient[] = [];
  isLoading = false;

  // Clientes (autocomplete)
  clients: any[] = [];
  filteredClients: any[] = [];
  clientSearchTerm: string = '';
  selectedClient: any = null;

  // Filtros
  startDate: Date | null = null;
  endDate: Date | null = null;
  activeFilterLabel: string = 'de todas';
  statusFilter: string = '';   // 'Pagado' | 'Pendiente'
  methodFilter: string = '';   // 'Efectivo' | 'Cheque' | 'Transferencia'
  accountFilter: string = '';  // 'Rober BBVA' | 'Jess BBVA'

  // Totales generales
  summary = { sales: 0, total: 0, paid: 0, balance: 0 };

  private readonly methodNames: { [key: string]: string } = {
    'Cash': 'Efectivo',
    'Check': 'Cheque',
    'Transfer': 'Transferencia'
  };

  constructor(private api: ApiService) { }

  ngOnInit(): void {
    this.api.getClients().subscribe(data => {
      this.clients = [...data].sort((a, b) => a.name.localeCompare(b.name));
      this.filteredClients = this.clients;
    });
    this.loadData();
  }

  // ===== Carga de datos =====

  loadData() {
    const start = this.startDate ? this.formatDateForAPI(this.startDate) : undefined;
    const end = this.endDate ? this.formatDateForAPI(this.endDate) : undefined;

    this.isLoading = true;
    // Las ventas se filtran por fecha de venta; los pagos se traen completos
    // para que el saldo de cada venta siempre sea correcto.
    forkJoin({
      sales: this.api.getSales(start, end),
      payments: this.api.getPayments()
    }).subscribe({
      next: ({ sales, payments }) => {
        this.sales = sales;
        this.paymentsBySale.clear();
        payments.forEach((p: any) => {
          const list = this.paymentsBySale.get(p.sale_id) || [];
          list.push({
            id: p.id,
            date: p.date,
            amount: parseFloat(p.amount) || 0,
            method: this.methodNames[p.method] || p.method || '-',
            bank_account: p.bank_account || ''
          });
          this.paymentsBySale.set(p.sale_id, list);
        });
        // Pagos en orden cronológico
        this.paymentsBySale.forEach(list =>
          list.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()));

        this.applyFilters();
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Error loading account statement', err);
        this.isLoading = false;
      }
    });
  }

  // ===== Filtros =====

  applyFilters() {
    const groupsMap = new Map<number, StatementClient>();

    for (const s of this.sales) {
      if (this.selectedClient && s.client_id !== this.selectedClient.id) continue;

      const payments = this.paymentsBySale.get(s.id) || [];
      const total = parseFloat(s.total) || 0;
      const paid = payments.reduce((sum, p) => sum + p.amount, 0);
      const balance = Math.max(total - paid, 0);
      const isPaid = balance <= 0.01;

      // Estado: Pagado = sin saldo; Pendiente = con saldo (incluye parcialmente pagadas)
      if (this.statusFilter === 'Pagado' && !isPaid) continue;
      if (this.statusFilter === 'Pendiente' && isPaid) continue;

      // Método / cuenta: la venta debe tener al menos un pago que coincida
      if (this.methodFilter && !payments.some(p => p.method === this.methodFilter)) continue;
      if (this.accountFilter && !payments.some(p => p.bank_account.toLowerCase() === this.accountFilter.toLowerCase())) continue;

      const sale: StatementSale = {
        id: s.id,
        folio: s.folio || `#${s.id}`,
        type: s.type === 'Invoice' ? 'Factura' : 'Remisión',
        date: s.date,
        total,
        paid,
        balance,
        status: isPaid ? 'Pagada' : (paid > 0 ? 'Parcialmente Pagada' : 'Pendiente'),
        services: s.services || '',
        payments,
        // una fila por pago (mínimo 1) + fila de subtotal si hay más de un pago
        rowSpan: Math.max(payments.length, 1) + (payments.length > 1 ? 1 : 0)
      };

      let group = groupsMap.get(s.client_id);
      if (!group) {
        group = { client_id: s.client_id, client_name: s.client_name, sales: [], total: 0, paid: 0, balance: 0, rowSpan: 0 };
        groupsMap.set(s.client_id, group);
      }
      group.sales.push(sale);
      group.total += total;
      group.paid += paid;
      group.balance += balance;
      group.rowSpan += sale.rowSpan;
    }

    // Clientes en orden alfabético; ventas en orden cronológico
    this.groups = [...groupsMap.values()].sort((a, b) => a.client_name.localeCompare(b.client_name));
    this.groups.forEach(g => g.sales.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()));

    this.summary = this.groups.reduce((acc, g) => ({
      sales: acc.sales + g.sales.length,
      total: acc.total + g.total,
      paid: acc.paid + g.paid,
      balance: acc.balance + g.balance
    }), { sales: 0, total: 0, paid: 0, balance: 0 });
  }

  onClientSearch() {
    const term = (typeof this.clientSearchTerm === 'string' ? this.clientSearchTerm : '').toLowerCase().trim();
    this.filteredClients = this.clients.filter(c => c.name.toLowerCase().includes(term));
    if (!term && this.selectedClient) {
      this.selectedClient = null;
      this.applyFilters();
    }
  }

  selectClient(event: any) {
    this.selectedClient = event.option.value;
    this.clientSearchTerm = this.selectedClient.name;
    this.applyFilters();
  }

  clearClient() {
    this.selectedClient = null;
    this.clientSearchTerm = '';
    this.filteredClients = this.clients;
    this.applyFilters();
  }

  applyDateFilters() {
    if (this.startDate && this.endDate) {
      if (this.activeFilterLabel === 'de todas') {
        this.activeFilterLabel = `del ${this.formatDisplayDate(this.startDate)} al ${this.formatDisplayDate(this.endDate)}`;
      }
      this.loadData();
    }
  }

  filterThisWeek() {
    const today = new Date();
    const first = new Date(today);
    first.setDate(today.getDate() - today.getDay());
    const last = new Date(first);
    last.setDate(first.getDate() + 6);
    this.setRange(first, last, 'de esta semana');
  }

  filterThisMonth() {
    const today = new Date();
    this.setRange(new Date(today.getFullYear(), today.getMonth(), 1),
      new Date(today.getFullYear(), today.getMonth() + 1, 0), 'de este mes');
  }

  filterThisYear() {
    const today = new Date();
    this.setRange(new Date(today.getFullYear(), 0, 1), new Date(today.getFullYear(), 11, 31), 'de este año');
  }

  private setRange(start: Date, end: Date, label: string) {
    this.startDate = start;
    this.endDate = end;
    this.activeFilterLabel = label;
    this.loadData();
  }

  clearFilters() {
    this.startDate = null;
    this.endDate = null;
    this.activeFilterLabel = 'de todas';
    this.statusFilter = '';
    this.methodFilter = '';
    this.accountFilter = '';
    this.selectedClient = null;
    this.clientSearchTerm = '';
    this.filteredClients = this.clients;
    this.loadData();
  }

  // ===== Utilidades =====

  formatDateForAPI(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  formatDisplayDate(value: any): string {
    if (!value) return '';
    const date = new Date(value);
    if (isNaN(date.getTime())) return '';
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${d}/${m}/${date.getFullYear()}`;
  }

  paymentDetail(p: StatementPayment): string {
    return p.bank_account ? `${p.method} · ${p.bank_account}` : p.method;
  }

  statusClass(status: string): string {
    if (status === 'Pagada') return 'status-paid';
    if (status === 'Parcialmente Pagada') return 'status-partial';
    return 'status-pending';
  }

  // ===== Exportar a Excel (mismo acomodo que en pantalla, con formato profesional) =====

  exportToExcel() {
    const numCols = 10;
    const currencyCols = new Set([4, 5, 7]);
    const header = ['Cliente', 'Folio Venta', 'Tipo', 'Fecha Venta', 'Total', 'Saldo', 'Estatus', 'Monto Pago', 'Fecha Pago', 'Método / Cuenta'];
    const subtitle = `Ventas ${this.activeFilterLabel}${this.selectedClient ? ' · Cliente: ' + this.selectedClient.name : ''} · Generado el ${this.formatDisplayDate(new Date())}`;

    const rows: any[][] = [
      ['ESTADO DE CUENTA', ...Array(numCols - 1).fill('')],
      [subtitle, ...Array(numCols - 1).fill('')],
      Array(numCols).fill(''),
      header
    ];

    // Metadatos por fila para aplicar estilos después de crear la hoja
    type RowKind = 'title' | 'subtitle' | 'blank' | 'header' | 'sale' | 'pay-subtotal' | 'client-total' | 'grand-total';
    const rowMeta: { kind: RowKind; hasClient?: boolean; saleStart?: boolean; status?: string; zeroBalance?: boolean; services?: string }[] = [
      { kind: 'title' },
      { kind: 'subtitle' },
      { kind: 'blank' },
      { kind: 'header' }
    ];

    for (const g of this.groups) {
      g.sales.forEach((s, si) => {
        const saleCells = [si === 0 ? g.client_name : '', s.folio, s.type, this.formatDisplayDate(s.date), s.total, s.balance, s.status];
        const blankSale = ['', '', '', '', '', '', ''];
        if (s.payments.length === 0) {
          rows.push([...saleCells, 'Sin pagos registrados', '', '']);
          rowMeta.push({ kind: 'sale', hasClient: si === 0, saleStart: si > 0, status: s.status, zeroBalance: s.balance <= 0.01, services: s.services });
        } else {
          s.payments.forEach((p, pi) => {
            rows.push([...(pi === 0 ? saleCells : blankSale), p.amount, this.formatDisplayDate(p.date), this.paymentDetail(p)]);
            rowMeta.push({
              kind: 'sale',
              hasClient: si === 0 && pi === 0,
              saleStart: si > 0 && pi === 0,
              status: pi === 0 ? s.status : undefined,
              zeroBalance: pi === 0 ? s.balance <= 0.01 : undefined,
              services: pi === 0 ? s.services : undefined
            });
          });
          if (s.payments.length > 1) {
            rows.push([...blankSale, s.paid, 'Total pagado', '']);
            rowMeta.push({ kind: 'pay-subtotal' });
          }
        }
      });
      rows.push(['', `Total ${g.client_name} (${g.sales.length} ${g.sales.length === 1 ? 'venta' : 'ventas'})`, '', '', g.total, g.balance, '', g.paid, '', '']);
      rowMeta.push({ kind: 'client-total', zeroBalance: g.balance <= 0.01 });
      rows.push(Array(numCols).fill(''));
      rowMeta.push({ kind: 'blank' });
    }

    rows.push(['TOTAL GENERAL', `${this.summary.sales} ventas`, '', '', this.summary.total, this.summary.balance, '', this.summary.paid, '', '']);
    rowMeta.push({ kind: 'grand-total' });

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 28 }, { wch: 14 }, { wch: 11 }, { wch: 13 }, { wch: 15 }, { wch: 15 }, { wch: 21 }, { wch: 15 }, { wch: 14 }, { wch: 26 }];
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: numCols - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: numCols - 1 } }
    ];
    ws['!rows'] = rowMeta.map(m => {
      if (m.kind === 'title') return { hpt: 28 };
      if (m.kind === 'header' || m.kind === 'grand-total') return { hpt: 24 };
      if (m.kind === 'client-total') return { hpt: 22 };
      if (m.kind === 'blank') return { hpt: 10 };
      return { hpt: 19 };
    });

    const thinGray = { style: 'thin', color: { rgb: 'FFD1D5DB' } };
    const medNavy = { style: 'medium', color: { rgb: 'FF1E3A5F' } };
    const dashedSep = { style: 'dashed', color: { rgb: 'FF94A3B8' } };

    for (let r = 0; r < rows.length; r++) {
      const meta = rowMeta[r];
      for (let c = 0; c < numCols; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (!ws[addr]) ws[addr] = { t: 's', v: '' };
        const cell = ws[addr];
        const isNum = currencyCols.has(c);
        if (isNum && typeof cell.v === 'number') cell.z = '"$"#,##0.00';

        const align = { vertical: 'center', horizontal: isNum ? 'right' : (c === 2 || c === 3 || c === 8 ? 'center' : 'left') };
        const border: any = c === 7 ? { left: dashedSep } : {};

        if (meta.kind === 'title') {
          cell.s = {
            fill: { fgColor: { rgb: 'FF1E3A5F' } },
            font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: 'FFFFFFFF' } },
            alignment: { vertical: 'center', horizontal: 'left' }
          };
        } else if (meta.kind === 'subtitle') {
          cell.s = {
            fill: { fgColor: { rgb: 'FFEAF1FB' } },
            font: { name: 'Calibri', sz: 10, italic: true, color: { rgb: 'FF1E3A5F' } },
            alignment: { vertical: 'center', horizontal: 'left' }
          };
        } else if (meta.kind === 'header') {
          cell.s = {
            fill: { fgColor: { rgb: 'FF2563EB' } },
            font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFFFF' } },
            alignment: align,
            border: { top: medNavy, bottom: medNavy, left: c === 7 ? dashedSep : thinGray, right: thinGray }
          };
        } else if (meta.kind === 'sale') {
          const style: any = {
            font: { name: 'Calibri', sz: 10, color: { rgb: 'FF1F2937' } },
            alignment: align,
            border: { ...border }
          };
          if (meta.saleStart) style.border.top = thinGray;

          // Resaltar nombre del cliente
          if (c === 0 && meta.hasClient) {
            style.fill = { fgColor: { rgb: 'FFEFF6FF' } };
            style.font = { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FF1E3A5F' } };
            style.border.bottom = thinGray;
          }
          // Folio en negrita + nota/comentario con la descripción del servicio
          if (c === 1 && cell.v) {
            style.font = { ...style.font, bold: true };
            if (meta.services) {
              cell.c = [{ a: 'Servicios', t: meta.services }];
              (cell.c as any).hidden = true;
            }
          }
          // Saldo con color
          if (c === 5 && typeof cell.v === 'number') {
            style.font = { ...style.font, bold: true, color: { rgb: meta.zeroBalance ? 'FF059669' : 'FFD97706' } };
          }
          // Estatus con relleno sutil
          if (c === 6 && meta.status) {
            const statusColors: { [k: string]: { bg: string; fg: string } } = {
              'Pagada': { bg: 'FFD1FAE5', fg: 'FF065F46' },
              'Parcialmente Pagada': { bg: 'FFE0F2FE', fg: 'FF075985' },
              'Pendiente': { bg: 'FFFEF3C7', fg: 'FF92400E' }
            };
            const sc = statusColors[meta.status];
            if (sc) {
              style.fill = { fgColor: { rgb: sc.bg } };
              style.font = { name: 'Calibri', sz: 10, bold: true, color: { rgb: sc.fg } };
              style.alignment = { vertical: 'center', horizontal: 'center' };
            }
          }
          // Texto "Sin pagos registrados"
          if (c === 7 && typeof cell.v === 'string') {
            style.font = { name: 'Calibri', sz: 9, italic: true, color: { rgb: 'FF9CA3AF' } };
          }
          cell.s = style;
        } else if (meta.kind === 'pay-subtotal') {
          cell.s = {
            font: { name: 'Calibri', sz: 10, bold: c === 7, italic: c === 8, color: { rgb: c === 7 ? 'FF111827' : 'FF6B7280' } },
            alignment: align,
            border: c === 7 ? { ...border, top: { style: 'medium', color: { rgb: 'FF111827' } } } : border
          };
        } else if (meta.kind === 'client-total') {
          cell.s = {
            fill: { fgColor: { rgb: 'FFF1F5F9' } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: c === 5 ? (meta.zeroBalance ? 'FF059669' : 'FFD97706') : 'FF0F172A' } },
            alignment: align,
            border: { ...border, top: thinGray, bottom: medNavy }
          };
        } else if (meta.kind === 'grand-total') {
          cell.s = {
            fill: { fgColor: { rgb: 'FF1E3A5F' } },
            font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFFFF' } },
            alignment: align,
            border: { top: medNavy, bottom: medNavy, ...(c === 7 ? { left: dashedSep } : {}) }
          };
        }
      }
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Estado de Cuenta');
    const suffix = this.selectedClient ? ` - ${this.selectedClient.name}` : '';
    XLSX.writeFile(wb, `Estado_de_Cuenta${suffix}.xlsx`);
  }
}

