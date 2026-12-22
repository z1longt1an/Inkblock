// Company details used across the site (footer, privacy policy).

export const company = {
  name: 'Inkblock',
  legalName: 'Inkblock Ltd',
  email: 'hello@inkblock.uk',
  url: 'https://inkblock.uk',
  founded: 2026,

  // Shown in small print on the privacy page (UK company disclosure rules).
  // Copy them from the certificate of incorporation or the Companies House register.
  registeredIn: 'England and Wales',
  companyNumber: '17647095',
  registeredOffice: '17 Durban Road, London, E15 3BW',
};

/** True once all the registration details above are filled in. */
export const hasRegistration = Boolean(company.registeredIn && company.companyNumber && company.registeredOffice);

if (!hasRegistration) {
  console.warn('[inkblock] Registration details in src/site.ts are empty, so they are not shown on the privacy page yet.');
}
