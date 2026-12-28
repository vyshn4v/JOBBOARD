import type { HrContactDto } from '../types/index.js';

export interface HrDisplayCompany {
  id: string;
  name: string;
  isPrimary: boolean;
  applicationCount: number;
  cautiousApplicationCount: number;
}

export function getHrCompanies(hr: HrContactDto): HrDisplayCompany[] {
  const byId = new Map<string, HrDisplayCompany>();

  if (hr.companyId && hr.companyName) {
    byId.set(hr.companyId, {
      id: hr.companyId,
      name: hr.companyName,
      isPrimary: true,
      applicationCount: 0,
      cautiousApplicationCount: 0
    });
  }

  for (const linked of hr.linkedCompanies ?? []) {
    const existing = byId.get(linked.id);
    if (existing) {
      existing.applicationCount = linked.applicationCount;
      existing.cautiousApplicationCount = linked.cautiousApplicationCount;
    } else {
      byId.set(linked.id, {
        id: linked.id,
        name: linked.name,
        isPrimary: false,
        applicationCount: linked.applicationCount,
        cautiousApplicationCount: linked.cautiousApplicationCount
      });
    }
  }

  return Array.from(byId.values());
}

export function isHrLinkedToCompany(hr: HrContactDto, companyId: string): boolean {
  if (!companyId) {
    return false;
  }
  if (hr.companyId === companyId) {
    return true;
  }
  return (hr.linkedCompanies ?? []).some((company) => company.id === companyId);
}
