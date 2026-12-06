export type DocumentType = 'INBOUND' | 'OUTBOUND' | 'PUTAWAY' | 'TRANSFER' | 'COUNT';
export interface AssignmentDetails {
  pickingConflicts: Array<{
    locationId: number;
    locationPath: string;
    orderNo: string;
    employeeName: string;
  }>;
  documentCreatedBy: number;
  assignment: {
    assignedTo: number;
    status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
    createdBy: number;
    updatedBy?: number;
    approvedAt: string | null;
  } | null;
  candidates: Array<{ id: number; fullName: string | null; username: string | null }>;
  reviewer: { fullName: string | null; username: string | null } | null;
}
