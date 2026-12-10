import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { GovernmentServicesTab } from '@/components/admin/GovernmentServicesTab';
import type { AuthorityDepartment, AuthorityOrganization } from '@/lib/services/authorityTypes';

const {
  mockFetchDepartments,
  mockFetchAnnouncementsForCity,
  mockFetchOrganizationsForCity,
  mockSaveOrganizationContact,
  mockDeleteOrganizationContact,
} = vi.hoisted(() => ({
  mockFetchDepartments: vi.fn(),
  mockFetchAnnouncementsForCity: vi.fn(),
  mockFetchOrganizationsForCity: vi.fn(),
  mockSaveOrganizationContact: vi.fn(),
  mockDeleteOrganizationContact: vi.fn(),
}));

vi.mock('@/lib/services/authorityService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/services/authorityService')>();
  return {
    ...actual,
    fetchDepartments: mockFetchDepartments,
    fetchAnnouncementsForCity: mockFetchAnnouncementsForCity,
    fetchOrganizationsForCity: mockFetchOrganizationsForCity,
    saveOrganizationContact: mockSaveOrganizationContact,
    deleteOrganizationContact: mockDeleteOrganizationContact,
  };
});

vi.mock('@/hooks/useCity', () => {
  const ctx = {
    currentCity: {
      id: '644b68eb-472c-40d3-9f83-c7d26e121498',
      slug: 'muktainagar',
      name: 'Muktainagar',
      name_mr: 'मुक्ताईनगर',
      district_id: 'dist-1',
      is_active: true,
    },
    allVillages: [],
    currentVillage: null,
    townName: 'Muktainagar',
    townBrand: 'ApnaTown',
  };
  return { useCity: () => ctx, useOptionalCity: () => ctx };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'admin-1' }, isAdmin: true, isShopkeeper: false, loading: false }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: () => ({
      select: () => ({ eq: () => ({ order: () => Promise.resolve({ data: [], error: null }) }) }),
    }),
  },
}));

const DEPARTMENTS: AuthorityDepartment[] = [
  {
    id: '74454c43-6cb7-4493-b2a8-a5b0613e98e5',
    slug: 'water',
    name: 'Water Supply Department',
    name_mr: 'पाणी पुरवठा विभाग',
    icon: 'Droplets',
    color_theme: 'blue',
    sort_order: 1,
    is_active: true,
  },
];

const INITIAL_ORG: AuthorityOrganization = {
  id: 'abb01fb9-e141-4e14-81df-f245bf4ec310',
  department_ids: ['74454c43-6cb7-4493-b2a8-a5b0613e98e5'],
  city_id: '644b68eb-472c-40d3-9f83-c7d26e121498',
  name: 'Muktainagar Water Works',
  name_mr: 'मुक्ताईनगर पाणी पुरवठा',
  helpline_phone: '02583-222101',
  emergency_phone: '9822001100',
  is_demo: false,
  is_verified: true,
  is_active: true,
};

describe('GovernmentServicesTab Helpline CRUD', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchDepartments.mockResolvedValue(DEPARTMENTS);
    mockFetchAnnouncementsForCity.mockResolvedValue([]);
    mockFetchOrganizationsForCity.mockResolvedValue([INITIAL_ORG]);
    mockSaveOrganizationContact.mockResolvedValue(INITIAL_ORG);
    mockDeleteOrganizationContact.mockResolvedValue(true);
  });

  it('supports creating, updating, and 2-tap deleting helplines inside existing Contacts sub-tab', async () => {
    render(
      <I18nProvider>
        <MemoryRouter>
          <GovernmentServicesTab />
        </MemoryRouter>
      </I18nProvider>,
    );

    // Switch to existing Department Contacts & Helplines sub-tab
    fireEvent.click(await screen.findByRole('button', { name: /Department Contacts & Helplines/i }));
    expect(await screen.findByText('Muktainagar Water Works')).toBeInTheDocument();

    // 1. CREATE new helpline
    fireEvent.click(screen.getByRole('button', { name: /Add Helpline \/ Department/i }));
    expect(screen.getByText('Add Helpline / Department Contact')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Muktainagar Police Control Room/i), {
      target: { value: 'Muktainagar Fire Station' },
    });
    fireEvent.change(screen.getByPlaceholderText(/02583-222101 or 1912/i), {
      target: { value: '101' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create Helpline Contact/i }));

    await waitFor(() => {
      expect(mockSaveOrganizationContact).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Muktainagar Fire Station',
          helpline_phone: '101',
          is_demo: false,
        }),
      );
    });

    // 2. UPDATE existing helpline
    fireEvent.click(screen.getByRole('button', { name: /Edit Department Details/i }));
    expect(screen.getByText('Edit Department Contacts & Officer Roster')).toBeInTheDocument();
    const phoneInput = screen.getByDisplayValue('02583-222101');
    fireEvent.change(phoneInput, { target: { value: '02583-222999' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Department Profile/i }));

    await waitFor(() => {
      expect(mockSaveOrganizationContact).toHaveBeenLastCalledWith(
        expect.objectContaining({
          id: INITIAL_ORG.id,
          helpline_phone: '02583-222999',
        }),
      );
    });

    // 3. DELETE helpline (2-tap ConfirmTapButton)
    const delBtn = screen.getByRole('button', { name: /Delete Muktainagar Water Works/i });
    fireEvent.click(delBtn);
    await screen.findByText('Delete?');
    fireEvent.click(delBtn);

    await waitFor(() => {
      expect(mockDeleteOrganizationContact).toHaveBeenCalledWith(INITIAL_ORG.id);
    });
  });

  it('rejects alphabetic strings and invalid WhatsApp/email in helpline modal without saving', async () => {
    render(
      <I18nProvider>
        <MemoryRouter>
          <GovernmentServicesTab />
        </MemoryRouter>
      </I18nProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Department Contacts & Helplines/i }));
    await screen.findByText('Muktainagar Water Works');

    fireEvent.click(screen.getByRole('button', { name: /Add Helpline \/ Department/i }));
    fireEvent.change(screen.getByPlaceholderText(/Muktainagar Police Control Room/i), {
      target: { value: 'Muktainagar Water Desk' },
    });
    fireEvent.change(screen.getByPlaceholderText(/02583-222101 or 1912/i), {
      target: { value: 'not-a-phone-string' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. 919822001100/i), {
      target: { value: '12345' },
    });
    fireEvent.change(screen.getByPlaceholderText(/helpdesk@municipal\.gov\.in/i), {
      target: { value: 'invalid-email' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Create Helpline Contact/i }));

    expect(
      await screen.findByText(/Enter a valid helpline number/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Enter a valid 10-digit WhatsApp mobile number/i)).toBeInTheDocument();
    expect(screen.getByText(/Enter a valid email address/i)).toBeInTheDocument();
    expect(mockSaveOrganizationContact).not.toHaveBeenCalled();
  });
});
