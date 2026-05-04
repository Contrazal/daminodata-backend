// backend/scripts/importFromCSV.js
const fs = require("fs");
const path = require("path");
const csv = require("csv-parser"); // npm install csv-parser d'abord
const { sequelize } = require("../src/config/database");
const Company = require("../src/models/Company");

async function importCompanies(csvFilePath) {
  const companies = [];
  let rowCount = 0;

  return new Promise((resolve, reject) => {
    fs.createReadStream(csvFilePath)
      .pipe(csv())
      .on("data", (row) => {
        rowCount++;

        // Adapter les noms de colonnes selon ton fichier CSV source
        const company = {
          legalName: row.legal_name || row.CorporationName || row.BusinessName,
          tradeName: row.trade_name || row.OperatingName,
          businessNumber:
            row.business_number || row.NEQ || row.CorporationNumber,
          legalStatus: row.legal_status || row.Status,
          incorporationDate: row.incorporation_date || row.IncorporationDate,
          address: row.address || row.RegisteredOfficeAddress,
          city: row.city || row.City,
          province: row.province || row.Province,
          postalCode: row.postal_code || row.PostalCode,
          industryCode: row.naics || row.NAICS, // Code NAICS
          industryName: row.industry_name,
          employeeCount: row.employee_count
            ? parseInt(row.employee_count)
            : null,
          employeeRange: row.employee_range,
          revenue: row.revenue ? parseFloat(row.revenue) : null,
          revenueRange: row.revenue_range,
          website: row.website,
          // Score calculé automatiquement après import
        };

        companies.push(company);
      })
      .on("end", async () => {
        console.log(`📄 ${rowCount} lignes lues`);

        try {
          // Import par lots de 1000 pour éviter les timeout
          const batchSize = 1000;
          for (let i = 0; i < companies.length; i += batchSize) {
            const batch = companies.slice(i, i + batchSize);
            await Company.bulkCreate(batch, {
              ignoreDuplicates: true, // Ignore les NEQ déjà existants
              updateOnDuplicate: [
                "legalName",
                "address",
                "employeeCount",
                "lastUpdated",
              ],
            });
            console.log(
              `✅ ${Math.min(i + batchSize, companies.length)}/${companies.length} importés`,
            );
          }

          // Mettre à jour les scores de complétude
          const allCompanies = await Company.findAll();
          for (const company of allCompanies) {
            company.dataCompletenessScore =
              company.calculateCompletenessScore();
            await company.save();
          }

          console.log(
            `🎉 Import terminé : ${companies.length} entreprises ajoutées`,
          );
          resolve();
        } catch (error) {
          console.error("❌ Erreur import:", error);
          reject(error);
        }
      })
      .on("error", reject);
  });
}

// Exécution
const filePath = process.argv[2];
if (!filePath) {
  console.error("Usage: node importFromCSV.js <chemin_du_fichier.csv>");
  process.exit(1);
}

importCompanies(filePath)
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
