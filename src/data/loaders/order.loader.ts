/**
 * Patient Order Data Loader
 * Loads patient order data from HIS exports (CSV/Excel), with desensitization
 */

import * as fs from 'fs';
import * as path from 'path';
import * as XLSX from 'xlsx';
import { Patient, PatientOrder } from '../../types/drug.types';

export interface OrderLoaderOptions {
  format: 'csv' | 'xlsx' | 'auto';
  skipDesensitization?: boolean;
}

export interface OrderValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  totalOrders: number;
  totalPatients: number;
}

/**
 * Desensitize patient data by removing/masking sensitive information
 * Keeps medical data intact for analysis
 */
export function desensitizePatient(patient: Patient): Patient {
  return {
    id: patient.id,
    name: '[REDACTED]',  // Remove real name
    medicalRecordNumber: maskMRN(patient.medicalRecordNumber || ''),
    department: patient.department,
    orders: patient.orders.map(desensitizeOrder),
  };
}

export function desensitizeOrder(order: PatientOrder): PatientOrder {
  return {
    ...order,
    patientId: maskPatientId(order.patientId),
    prescriber: '[REDACTED]',  // Remove prescriber name
  };
}

/**
 * Mask Medical Record Number while preserving format for internal use
 * Example: MRN-2023-001234567 -> MRN-2023-****567
 */
function maskMRN(mrn: string): string {
  if (!mrn || mrn.length < 4) return '****';
  if (mrn.includes('-')) {
    const parts = mrn.split('-');
    if (parts.length >= 3) {
      return `${parts[0]}-${parts[1]}-****${parts[parts.length - 1].slice(-3)}`;
    }
  }
  return `****${mrn.slice(-4)}`;
}

/**
 * Mask patient ID
 */
function maskPatientId(patientId: string): string {
  if (!patientId) return 'UNKNOWN';
  if (patientId.length <= 4) return '****';
  return `****${patientId.slice(-4)}`;
}

/**
 * Parse patient orders from CSV content
 * Expected CSV format:
 * order_id,patient_id,patient_name,medical_record_number,drug_id,drug_name,dosage,frequency,route,department,prescriber,order_date
 */
export function parseOrdersFromCSV(content: string, desensitize = true): Patient[] {
  const lines = content.trim().split('\n');
  if (lines.length < 2) {
    return [];
  }

  const headers = lines[0].toLowerCase().split(',').map(h => h.trim());
  const patientMap = new Map<string, Patient>();

  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    if (values.length < 6) continue;

    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = values[index] || '';
    });

    const patientId = record.patient_id || record.patientid || '';
    const orderId = record.order_id || record.orderid || `order_${i}`;

    if (!patientId) {
      console.warn(`Warning: Missing patient_id at line ${i + 1}, skipping`);
      continue;
    }

    // Get or create patient
    let patient = patientMap.get(patientId);
    if (!patient) {
      patient = {
        id: patientId,
        name: record.patient_name || record.patientname || '[REDACTED]',
        medicalRecordNumber: record.medical_record_number || record.mrn || '',
        department: record.department || record.dept || '',
        orders: [],
      };
      patientMap.set(patientId, patient);
    }

    // Create order
    const order: PatientOrder = {
      id: orderId,
      patientId: patientId,
      drugId: record.drug_id || record.drugid || '',
      drugName: record.drug_name || record.drugname || '',
      dosage: record.dosage || record.dose || '',
      frequency: record.frequency || record.freq || '',
      route: record.route || record.administration_route || '',
      department: record.department || record.dept || patient.department,
      prescriber: record.prescriber || '',
      orderDate: record.order_date || record.orderdate ? new Date(record.order_date || record.orderdate) : new Date(),
    };

    patient.orders.push(order);
  }

  let patients = Array.from(patientMap.values());

  // Apply desensitization if enabled
  if (desensitize) {
    patients = patients.map(desensitizePatient);
  }

  return patients;
}

/**
 * Parse CSV line handling quoted values
 */
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result;
}

/**
 * Parse patient orders from Excel (.xlsx) file
 */
export function parseOrdersFromExcel(filePath: string, desensitize = true): Patient[] {
  const workbook = XLSX.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

  if (!data || data.length < 2) {
    return [];
  }

  const headers = (data[0] as string[]).map(h => String(h).toLowerCase().trim());
  const patientMap = new Map<string, Patient>();

  for (let i = 1; i < data.length; i++) {
    const row = data[i] as string[];
    if (!row || row.length < 5) continue;

    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = row[index] ? String(row[index]).trim() : '';
    });

    const patientId = record.patient_id || record.patientid || record['patient id'] || '';
    const orderId = record.order_id || record.orderid || record['order id'] || `order_${i}`;

    if (!patientId) continue;

    // Get or create patient
    let patient = patientMap.get(patientId);
    if (!patient) {
      patient = {
        id: patientId,
        name: record.patient_name || record.patientname || record['patient name'] || '[REDACTED]',
        medicalRecordNumber: record.medical_record_number || record.mrn || '',
        department: record.department || record.dept || '',
        orders: [],
      };
      patientMap.set(patientId, patient);
    }

    // Parse order date
    let orderDate: Date | undefined;
    if (record.order_date || record.orderdate) {
      const parsed = new Date(record.order_date || record.orderdate || '');
      if (!isNaN(parsed.getTime())) {
        orderDate = parsed;
      }
    }

    const order: PatientOrder = {
      id: orderId,
      patientId: patientId,
      drugId: record.drug_id || record.drugid || record['drug id'] || '',
      drugName: record.drug_name || record.drugname || record['drug name'] || '',
      dosage: record.dosage || record.dose || '',
      frequency: record.frequency || record.freq || '',
      route: record.route || record.administration_route || '',
      department: record.department || record.dept || patient.department,
      prescriber: record.prescriber || '',
      orderDate,
    };

    patient.orders.push(order);
  }

  let patients = Array.from(patientMap.values());

  if (desensitize) {
    patients = patients.map(desensitizePatient);
  }

  return patients;
}

/**
 * Load patient orders from file (auto-detect format)
 */
export function loadOrdersFromFile(
  filePath: string,
  options?: Partial<OrderLoaderOptions>
): Patient[] {
  const ext = path.extname(filePath).toLowerCase();
  const desensitize = options?.skipDesensitization !== true;

  if (ext === '.xlsx' || ext === '.xls') {
    return parseOrdersFromExcel(filePath, desensitize);
  }

  // Default to CSV
  const content = fs.readFileSync(filePath, 'utf-8');
  return parseOrdersFromCSV(content, desensitize);
}

/**
 * Validate patient order data
 */
export function validateOrders(patients: Patient[]): OrderValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let totalOrders = 0;

  if (patients.length === 0) {
    errors.push('No patients found in data');
    return { valid: false, errors, warnings, totalOrders: 0, totalPatients: 0 };
  }

  patients.forEach((patient, pIndex) => {
    if (!patient.id) {
      errors.push(`Patient at index ${pIndex} missing id`);
    }

    if (!patient.medicalRecordNumber) {
      warnings.push(`Patient ${patient.id}: missing medical record number`);
    }

    if (patient.orders.length === 0) {
      warnings.push(`Patient ${patient.id}: no orders found`);
    }

    patient.orders.forEach((order, oIndex) => {
      totalOrders++;

      if (!order.drugName && !order.drugId) {
        errors.push(`Patient ${patient.id}, Order ${oIndex}: missing drug identifier`);
      }

      if (!order.orderDate) {
        warnings.push(`Patient ${patient.id}, Order ${oIndex}: missing order date`);
      }

      if (!order.department) {
        warnings.push(`Patient ${patient.id}, Order ${oIndex}: missing department`);
      }
    });
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    totalOrders,
    totalPatients: patients.length,
  };
}

/**
 * Export patients and orders to CSV format
 */
export function exportPatientsToCSV(patients: Patient[]): string {
  const headers = [
    'patient_id', 'patient_name', 'mrn', 'department',
    'order_id', 'drug_id', 'drug_name', 'dosage', 'frequency', 'route',
    'prescriber', 'order_date', 'order_department'
  ];

  const lines = [headers.join(',')];

  patients.forEach(patient => {
    patient.orders.forEach(order => {
      const row = [
        escapeCSV(patient.id),
        escapeCSV(patient.name || ''),
        escapeCSV(patient.medicalRecordNumber || ''),
        escapeCSV(patient.department || ''),
        escapeCSV(order.id),
        escapeCSV(order.drugId),
        escapeCSV(order.drugName),
        escapeCSV(order.dosage || ''),
        escapeCSV(order.frequency || ''),
        escapeCSV(order.route || ''),
        escapeCSV(order.prescriber || ''),
        escapeCSV(order.orderDate ? order.orderDate.toISOString() : ''),
        escapeCSV(order.department || ''),
      ];
      lines.push(row.join(','));
    });
  });

  return lines.join('\n');
}

/**
 * Export patients and orders to Excel format
 */
export function exportPatientsToExcel(patients: Patient[]): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();
  const data: (string | number | null)[][] = [];

  const headers = [
    'patient_id', 'patient_name', 'mrn', 'department',
    'order_id', 'drug_id', 'drug_name', 'dosage', 'frequency', 'route',
    'prescriber', 'order_date', 'order_department'
  ];
  data.push(headers);

  patients.forEach(patient => {
    patient.orders.forEach(order => {
      data.push([
        patient.id,
        patient.name || '',
        patient.medicalRecordNumber || '',
        patient.department || '',
        order.id,
        order.drugId,
        order.drugName,
        order.dosage || '',
        order.frequency || '',
        order.route || '',
        order.prescriber || '',
        order.orderDate ? order.orderDate.toISOString() : '',
        order.department || '',
      ]);
    });
  });

  const worksheet = XLSX.utils.aoa_to_sheet(data);
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Patient Orders');

  return workbook;
}

function escapeCSV(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Create sample patient order data for testing
 */
export function createSamplePatients(): Patient[] {
  return [
    {
      id: 'P001',
      name: '张三',
      medicalRecordNumber: 'MRN-2024-000123',
      department: '心内科',
      orders: [
        {
          id: 'ORD001',
          patientId: 'P001',
          drugId: 'rx_197361',
          drugName: '华法林',
          dosage: '3mg',
          frequency: 'QD',
          route: '口服',
          department: '心内科',
          prescriber: '李医生',
          orderDate: new Date('2024-01-15'),
        },
        {
          id: 'ORD002',
          patientId: 'P001',
          drugId: 'rx_310965',
          drugName: '地高辛',
          dosage: '0.25mg',
          frequency: 'QD',
          route: '口服',
          department: '心内科',
          prescriber: '李医生',
          orderDate: new Date('2024-01-15'),
        },
        {
          id: 'ORD003',
          patientId: 'P001',
          drugId: 'rx_1049221',
          drugName: '胺碘酮',
          dosage: '200mg',
          frequency: 'BID',
          route: '口服',
          department: '心内科',
          prescriber: '王医生',
          orderDate: new Date('2024-01-20'),
        },
      ],
    },
    {
      id: 'P002',
      name: '李四',
      medicalRecordNumber: 'MRN-2024-000456',
      department: '内分泌科',
      orders: [
        {
          id: 'ORD004',
          patientId: 'P002',
          drugId: 'rx_197361',
          drugName: '二甲双胍',
          dosage: '500mg',
          frequency: 'BID',
          route: '口服',
          department: '内分泌科',
          prescriber: '赵医生',
          orderDate: new Date('2024-01-10'),
        },
        {
          id: 'ORD005',
          patientId: 'P002',
          drugId: 'rx_310965',
          drugName: '胰岛素',
          dosage: '12U',
          frequency: 'QD',
          route: '皮下',
          department: '内分泌科',
          prescriber: '赵医生',
          orderDate: new Date('2024-01-10'),
        },
        {
          id: 'ORD006',
          patientId: 'P002',
          drugId: 'rx_756001',
          drugName: '阿司匹林',
          dosage: '100mg',
          frequency: 'QD',
          route: '口服',
          department: '内分泌科',
          prescriber: '孙医生',
          orderDate: new Date('2024-01-18'),
        },
      ],
    },
    {
      id: 'P003',
      name: '王五',
      medicalRecordNumber: 'MRN-2024-000789',
      department: '消化内科',
      orders: [
        {
          id: 'ORD007',
          patientId: 'P003',
          drugId: 'rx_318742',
          drugName: '氯吡格雷',
          dosage: '75mg',
          frequency: 'QD',
          route: '口服',
          department: '心内科',
          prescriber: '周医生',
          orderDate: new Date('2024-01-12'),
        },
        {
          id: 'ORD008',
          patientId: 'P003',
          drugId: 'rx_310965',
          drugName: '奥美拉唑',
          dosage: '20mg',
          frequency: 'QD',
          route: '口服',
          department: '消化内科',
          prescriber: '吴医生',
          orderDate: new Date('2024-01-12'),
        },
      ],
    },
    {
      id: 'P004',
      name: '赵六',
      medicalRecordNumber: 'MRN-2024-000321',
      department: '骨科',
      orders: [
        {
          id: 'ORD009',
          patientId: 'P004',
          drugId: 'rx_756001',
          drugName: '布洛芬',
          dosage: '300mg',
          frequency: 'TID',
          route: '口服',
          department: '骨科',
          prescriber: '郑医生',
          orderDate: new Date('2024-01-08'),
        },
        {
          id: 'ORD010',
          patientId: 'P004',
          drugId: 'rx_197361',
          drugName: '华法林',
          dosage: '2.5mg',
          frequency: 'QD',
          route: '口服',
          department: '骨科',
          prescriber: '郑医生',
          orderDate: new Date('2024-01-08'),
        },
      ],
    },
  ];
}

/**
 * Test the order loader
 */
export function testOrderLoader(): void {
  console.log('Testing Patient Order Loader...\n');

  // Test sample data
  const samples = createSamplePatients();
  console.log('Sample Data:', samples.length, 'patients created');

  samples.forEach(p => {
    console.log(`  Patient ${p.id} (${p.name}):`, p.orders.length, 'orders');
  });

  // Test desensitization
  console.log('\nTesting Desensitization:');
  const desensitized = samples.map(desensitizePatient);
  desensitized.forEach(p => {
    console.log(`  Patient ${p.id} (${p.name}): name=${p.name}, mrn=${p.medicalRecordNumber}`);
  });

  // Test CSV export
  console.log('\nTesting CSV Export:');
  const csv = exportPatientsToCSV(samples);
  console.log('CSV preview (first 500 chars):');
  console.log(csv.substring(0, 500));

  // Test validation
  console.log('\nTesting Validation:');
  const validation = validateOrders(samples);
  console.log('Validation:', validation);
}
