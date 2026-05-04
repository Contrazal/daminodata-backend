const fs = require("fs");
const path = require("path");
const { sequelize } = require("../src/config/database");
const Company = require("../src/models/Company");

async function importCompanies(csvFilePath) {
  try {
    // Connexion à la DB
    await sequelize.authenticate();
    console.log("✅ Connecté à PostgreSQL");

    // Lire le fichier CSV
    const csvContent = fs.readFileSync(csvFilePath, "utf-8");
    const lines = csvContent.split("\n");
    const headers = lines[0].split(",");

    const companies = [];

    // Parcourir les lignes (sauter l'en-tête)
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;

      // Gérer les champs entre guillemets
      const values = [];
      let inQuotes = false;
      let currentValue = "";

      for (let j = 0; j < lines[i].length; j++) {
        const char = lines[i][j];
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

      // Nettoyer les valeurs (enlever les guillemets)
      const cleanValues = values.map((v) => v.replace(/^"|"$/g, ""));

      const company = {
        legalName: cleanValues[0],
        tradeName: cleanValues[1] || null,
        businessNumber: cleanValues[2],
        legalStatus: cleanValues[3],
        incorporationDate: cleanValues[4],
        address: cleanValues[5],
        city: cleanValues[6],
        province: cleanValues[7],
        industryCode: cleanValues[8],
        employeeCount: parseInt(cleanValues[9]) || null,
        revenue: parseFloat(cleanValues[10]) || null,
        website: cleanValues[11] || null,
      };

      // Ajouter les réseaux sociaux
      if (cleanValues[12]) {
        company.socialMedia = {
          linkedin: cleanValues[12],
          twitter: null,
          facebook: null,
        };
      }

      companies.push(company);
    }

    console.log(`📄 ${companies.length} entreprises à importer`);

    // Importer les entreprises
    let imported = 0;
    for (const company of companies) {
      try {
        // Vérifier si l'entreprise existe déjà
        const existing = await Company.findOne({
          where: { businessNumber: company.businessNumber },
        });

        if (!existing) {
          // Calculer le score de complétude
          const newCompany = await Company.create(company);
          newCompany.dataCompletenessScore =
            newCompany.calculateCompletenessScore();
          await newCompany.save();
          imported++;
          console.log(`✅ Importé: ${company.legalName}`);
        } else {
          console.log(`⏭️ Déjà existant: ${company.legalName}`);
        }
      } catch (err) {
        console.error(`❌ Erreur pour ${company.legalName}:`, err.message);
      }
    }

    console.log(`\n🎉 Import terminé ! ${imported} entreprises ajoutées.`);

    // Afficher le total dans la DB
    const total = await Company.count();
    console.log(`📊 Total d'entreprises dans la base: ${total}`);
  } catch (error) {
    console.error("❌ Erreur:", error);
  } finally {
    await sequelize.close();
  }
}

// Exécution
const filePath = process.argv[2];
if (!filePath) {
  console.error("Usage: node import-from-csv.js <chemin_du_fichier.csv>");
  process.exit(1);
}

importCompanies(filePath);
