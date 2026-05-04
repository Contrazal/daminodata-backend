const fs = require('fs');
const path = require('path');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importCanadianBusinesses(csvFilePath) {
  console.log('🚀 Démarrage de l\'import des entreprises canadiennes...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const content = fs.readFileSync(csvFilePath, 'utf-8');
  const lines = content.split('\n');
  
  const headers = lines[0].split(',');
  console.log(`📋 En-têtes trouvés: ${headers.length} colonnes\n`);
  
  let companies = [];
  let imported = 0;
  let skipped = 0;
  
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    
    const values = [];
    let inQuotes = false;
    let currentValue = '';
    
    for (let j = 0; j < lines[i].length; j++) {
      const char = lines[i][j];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(currentValue.trim());
        currentValue = '';
      } else {
        currentValue += char;
      }
    }
    values.push(currentValue.trim());
    
    const cleanValues = values.map(v => v.replace(/^"|"$/g, ''));
    
    const company = {
      legalName: cleanValues[1] || null,
      tradeName: cleanValues[2] || null,
      address: cleanValues[16] || null,
      city: cleanValues[25] || null,
      province: cleanValues[26] || null,
      postalCode: cleanValues[17] || null,
      industryCode: cleanValues[9] || null,
      industryName: cleanValues[6] || null,
      employeeCount: cleanValues[27] ? parseInt(cleanValues[27]) : null,
      businessNumber: cleanValues[7] || null,
      legalStatus: cleanValues[28] || 'Active',
    };
    
    if (company.employeeCount) {
      if (company.employeeCount <= 10) company.employeeRange = '1-10';
      else if (company.employeeCount <= 50) company.employeeRange = '11-50';
      else if (company.employeeCount <= 200) company.employeeRange = '51-200';
      else if (company.employeeCount <= 500) company.employeeRange = '201-500';
      else company.employeeRange = '500+';
    }
    
    if (!company.legalName || company.legalName === '..') {
      skipped++;
      continue;
    }
    
    company.legalName = company.legalName.replace(/\.\./g, '').trim();
    if (company.tradeName) {
      company.tradeName = company.tradeName.replace(/\.\./g, '').trim();
      if (company.tradeName === '') company.tradeName = null;
    }
    
    companies.push(company);
    
    if (companies.length >= 100) {
      const result = await batchImportCompanies(companies);
      imported += result.imported;
      skipped += result.skipped;
      console.log(`📊 Progression: ${imported} importées, ${skipped} ignorées`);
      companies = [];
    }
  }
  
  if (companies.length > 0) {
    const result = await batchImportCompanies(companies);
    imported += result.imported;
    skipped += result.skipped;
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ DE L\'IMPORT');
  console.log('='.repeat(50));
  console.log(`✅ Entreprises importées: ${imported}`);
  console.log(`⏭️ Ignorées: ${skipped}`);
  
  const total = await Company.count();
  console.log(`📊 Total dans la base: ${total}`);
  
  await sequelize.close();
}

async function batchImportCompanies(companies) {
  let imported = 0;
  let skipped = 0;
  
  for (const company of companies) {
    try {
      const existing = await Company.findOne({
        where: {
          legalName: company.legalName,
          city: company.city,
          province: company.province
        }
      });
      
      if (!existing) {
        const newCompany = await Company.create(company);
        newCompany.dataCompletenessScore = newCompany.calculateCompletenessScore();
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

if (require.main === module) {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: node import-canada-business.js <chemin_du_fichier.csv>');
    process.exit(1);
  }
  importCanadianBusinesses(filePath);
}

module.exports = { importCanadianBusinesses };