const fs = require("fs");
const path = require("path");
const readline = require("readline");
const { sequelize } = require("../src/config/database");
const Company = require("../src/models/Company");

// Configuration
const BATCH_SIZE = 500; // Import par lots de 500
const NAICS_MAPPING = {
  21: "Extraction minière",
  22: "Services publics",
  23: "Construction",
  "31-33": "Fabrication",
  41: "Commerce de gros",
  "44-45": "Commerce de détail",
  "48-49": "Transport et entreposage",
  51: "Industrie de l'information",
  52: "Finance et assurances",
  53: "Immobilier",
  54: "Services professionnels",
  55: "Gestion de sociétés",
  56: "Services administratifs",
  61: "Enseignement",
  62: "Soins de santé",
  71: "Arts et spectacles",
  72: "Hébergement et restauration",
  81: "Autres services",
  91: "Administrations publiques",
};

function getIndustryName(naicsCode) {
  if (!naicsCode) return null;
  const prefix = naicsCode.toString().substring(0, 2);
  return NAICS_MAPPING[prefix] || null;
}

function parseEmployeeRange(employeeRange) {
  if (!employeeRange) return null;
  const ranges = {
    "1-4": { min: 1, max: 4, range: "1-4" },
    "5-9": { min: 5, max: 9, range: "5-9" },
    "10-19": { min: 10, max: 19, range: "10-19" },
    "20-49": { min: 20, max: 49, range: "20-49" },
    "50-99": { min: 50, max: 99, range: "50-99" },
    "100-199": { min: 100, max: 199, range: "100-199" },
    "200-499": { min: 200, max: 499, range: "200-499" },
    "500+": { min: 500, max: null, range: "500+" },
  };
  return ranges[employeeRange] || null;
}

function parseRevenueRange(revenueRange) {
  if (!revenueRange) return null;
  const ranges = {
    "0-100k": { min: 0, max: 100000, range: "0-100k", label: "< 100k $" },
    "100k-500k": {
      min: 100000,
      max: 500000,
      range: "100k-500k",
      label: "100k - 500k $",
    },
    "500k-1M": {
      min: 500000,
      max: 1000000,
      range: "500k-1M",
      label: "500k - 1M $",
    },
    "1M-5M": { min: 1000000, max: 5000000, range: "1M-5M", label: "1M - 5M $" },
    "5M-10M": {
      min: 5000000,
      max: 10000000,
      range: "5M-10M",
      label: "5M - 10M $",
    },
    "10M-50M": {
      min: 10000000,
      max: 50000000,
      range: "10M-50M",
      label: "10M - 50M $",
    },
    "50M-100M": {
      min: 50000000,
      max: 100000000,
      range: "50M-100M",
      label: "50M - 100M $",
    },
    "100M+": { min: 100000000, max: null, range: "100M+", label: "100M+ $" },
  };
  return ranges[revenueRange] || null;
}

async function importMassiveData(csvFilePath) {
  console.log("🚀 Démarrage de l'import massif...\n");

  await sequelize.authenticate();
  console.log("✅ Connecté à PostgreSQL\n");

  const fileStream = fs.createReadStream(csvFilePath);
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity,
  });

  let headers = null;
  let companies = [];
  let totalProcessed = 0;
  let totalImported = 0;
  let totalSkipped = 0;
  let lineNumber = 0;

  console.log("📖 Lecture du fichier CSV...\n");

  for await (const line of rl) {
    lineNumber++;

    if (lineNumber === 1) {
      headers = line.split(",").map((h) => h.replace(/"/g, "").trim());
      continue;
    }

    if (!line.trim()) continue;

    // Parser la ligne CSV
    const values = [];
    let inQuotes = false;
    let currentValue = "";

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === "," && !inQuotes) {
        values.push(currentValue);
        currentValue = "";
      } else {
        currentValue += char;
      }
    }
    values.push(currentValue);

    // Nettoyer les valeurs
    const cleanValues = values.map((v) => v.replace(/^"|"$/g, ""));

    // Construire l'objet entreprise
    const company = {
      legalName:
        cleanValues[headers.indexOf("legal_name")] ||
        cleanValues[headers.indexOf("Legal Name")] ||
        null,
      tradeName: cleanValues[headers.indexOf("trade_name")] || null,
      businessNumber:
        cleanValues[headers.indexOf("business_number")] ||
        cleanValues[headers.indexOf("BN")] ||
        null,
      legalStatus:
        cleanValues[headers.indexOf("legal_status")] ||
        cleanValues[headers.indexOf("Status")] ||
        "Active",
      incorporationDate:
        cleanValues[headers.indexOf("incorporation_date")] ||
        cleanValues[headers.indexOf("Founded")] ||
        null,
      address: cleanValues[headers.indexOf("address")] || null,
      city:
        cleanValues[headers.indexOf("city")] ||
        cleanValues[headers.indexOf("City")] ||
        null,
      province:
        cleanValues[headers.indexOf("province")] ||
        cleanValues[headers.indexOf("Province")] ||
        null,
      postalCode: cleanValues[headers.indexOf("postal_code")] || null,
      industryCode:
        cleanValues[headers.indexOf("naics")] ||
        cleanValues[headers.indexOf("NAICS")] ||
        null,
      website: cleanValues[headers.indexOf("website")] || null,
    };

    // Enrichir avec les données dérivées
    if (company.industryCode) {
      company.industryName = getIndustryName(company.industryCode);
    }

    // Gestion des employés
    const employeeField =
      cleanValues[headers.indexOf("employee_range")] ||
      cleanValues[headers.indexOf("Employees")];
    if (employeeField) {
      const employeeData = parseEmployeeRange(employeeField);
      if (employeeData) {
        company.employeeCount = employeeData.min
          ? Math.round(employeeData.min * 1.5)
          : 750;
        company.employeeRange = employeeData.range;
      } else if (!isNaN(parseInt(employeeField))) {
        company.employeeCount = parseInt(employeeField);
      }
    }

    // Gestion du revenu
    const revenueField =
      cleanValues[headers.indexOf("revenue_range")] ||
      cleanValues[headers.indexOf("Revenue")];
    if (revenueField) {
      const revenueData = parseRevenueRange(revenueField);
      if (revenueData) {
        company.revenue = revenueData.min ? revenueData.min * 1.5 : 150000000;
        company.revenueRange = revenueData.range;
      } else if (!isNaN(parseFloat(revenueField))) {
        company.revenue = parseFloat(revenueField);
      }
    }

    // Ne pas importer si pas de nom légal
    if (!company.legalName) {
      totalSkipped++;
      continue;
    }

    companies.push(company);
    totalProcessed++;

    // Import par lots
    if (companies.length >= BATCH_SIZE) {
      const result = await batchImport(companies);
      totalImported += result.imported;
      totalSkipped += result.skipped;
      console.log(
        `📊 Progression: ${totalProcessed} lignes lues, ${totalImported} importées`,
      );
      companies = [];
    }
  }

  // Importer le dernier lot
  if (companies.length > 0) {
    const result = await batchImport(companies);
    totalImported += result.imported;
    totalSkipped += result.skipped;
  }

  console.log("\n" + "=".repeat(50));
  console.log("📊 RÉSUMÉ DE L'IMPORT");
  console.log("=".repeat(50));
  console.log(`✅ Lignes traitées: ${totalProcessed}`);
  console.log(`✅ Entreprises importées: ${totalImported}`);
  console.log(`⏭️ Ignorées (doublons/erreurs): ${totalSkipped}`);

  const totalCompanies = await Company.count();
  console.log(`📊 Total entreprises dans la base: ${totalCompanies}`);

  await sequelize.close();
}

async function batchImport(companies) {
  let imported = 0;
  let skipped = 0;

  for (const company of companies) {
    try {
      const existing = await Company.findOne({
        where: { businessNumber: company.businessNumber },
      });

      if (!existing) {
        const newCompany = await Company.create(company);
        newCompany.dataCompletenessScore =
          newCompany.calculateCompletenessScore();
        await newCompany.save();
        imported++;
      } else {
        skipped++;
      }
    } catch (err) {
      skipped++;
    }
  }

  return { imported, skipped };
}

// Exécution
if (require.main === module) {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error("Usage: node import-massive.js <chemin_du_fichier.csv>");
    process.exit(1);
  }
  importMassiveData(filePath);
}

module.exports = { importMassiveData };
