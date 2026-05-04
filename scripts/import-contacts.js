const { sequelize } = require("../src/config/database");
const Company = require("../src/models/Company");
const Contact = require("../src/models/Contact");

// Données de test pour les contacts
const sampleContacts = [
  {
    firstName: "Jean",
    lastName: "Tremblay",
    jobTitle: "CEO",
    department: "Direction",
    decisionLevel: "C-Level",
    email: "jean.tremblay@damino.example",
    phone: "514-555-0101",
    consentGiven: true,
  },
  {
    firstName: "Marie",
    lastName: "Lavoie",
    jobTitle: "Directrice Marketing",
    department: "Marketing",
    decisionLevel: "Director",
    email: "marie.lavoie@damino.example",
    phone: "514-555-0102",
    consentGiven: true,
  },
  {
    firstName: "Pierre",
    lastName: "Gagnon",
    jobTitle: "VP Ventes",
    department: "Vente",
    decisionLevel: "C-Level",
    email: "pierre.gagnon@greenmaple.example",
    phone: "506-555-0201",
    consentGiven: true,
  },
  {
    firstName: "Sophie",
    lastName: "Leclerc",
    jobTitle: "Responsable RH",
    department: "RH",
    decisionLevel: "Manager",
    consentGiven: false,
  },
  {
    firstName: "David",
    lastName: "Roy",
    jobTitle: "Directeur Technique",
    department: "Informatique",
    decisionLevel: "Director",
    email: "david.roy@northstar.example",
    phone: "403-555-0301",
    consentGiven: true,
  },
];

async function importContacts() {
  await sequelize.authenticate();
  console.log("✅ Connecté à PostgreSQL");

  const companies = await Company.findAll();
  console.log(`📊 ${companies.length} entreprises trouvées`);

  let imported = 0;

  for (const company of companies) {
    const companyContacts = sampleContacts.map((contact) => ({
      ...contact,
      companyId: company.id,
      location: company.city,
      consentDate: contact.consentGiven ? new Date() : null,
      consentSource: contact.consentGiven ? "Website" : null,
      lastVerified: new Date(),
    }));

    for (const contactData of companyContacts) {
      try {
        const existing = await Contact.findOne({
          where: { email: contactData.email, companyId: company.id },
        });

        if (!existing) {
          await Contact.create(contactData);
          imported++;
        }
      } catch (err) {
        console.error(`Erreur pour ${contactData.email}:`, err.message);
      }
    }
  }

  console.log(`✅ ${imported} contacts importés`);
  await sequelize.close();
}

importContacts();
