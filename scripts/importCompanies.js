// backend/scripts/importCompanies.js
const fs = require("fs");
const csv = require("csv-parser");
const { sequelize } = require("../src/config/database");
const Company = require("../src/models/Company");

async function importCSV(filePath) {
  const companies = [];

  fs.createReadStream(filePath)
    .pipe(csv())
    .on("data", (row) => {
      companies.push({
        legalName: row.legal_name,
        businessNumber: row.neq,
        province: row.province,
        // ... autres champs
      });
    })
    .on("end", async () => {
      await Company.bulkCreate(companies);
      console.log(`${companies.length} entreprises importées`);
      process.exit();
    });
}

importCSV("./data/companies.csv");
