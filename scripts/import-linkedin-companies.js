const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importLinkedinCompanies() {
  console.log('🚀 Import des entreprises LinkedIn...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = "C:\\Users\\elvis\\Downloads\\Free_Business.csv";  // ← À adapter
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let skipped = 0;
  let batch = [];
  const BATCH_SIZE = 100;
  
  // Mapping des provinces (anglais/français)
  const regionMap = {
    'quebec': 'QC', 'québec': 'QC', 'ontario': 'ON', 'british columbia': 'BC',
    'alberta': 'AB', 'manitoba': 'MB', 'saskatchewan': 'SK', 'nova scotia': 'NS',
    'new brunswick': 'NB', 'newfoundland': 'NL', 'prince edward island': 'PE',
    'northwest territories': 'NT', 'yukon': 'YT', 'nunavut': 'NU'
  };
  
  // Mapping taille d'entreprise
  const getEmployeeCount = (size) => {
    if (!size) return null;
    if (size === '1-10') return { count: 5, range: '1-10' };
    if (size === '11-50') return { count: 30, range: '11-50' };
    if (size === '51-200') return { count: 125, range: '51-200' };
    if (size === '201-500') return { count: 350, range: '201-500' };
    if (size === '501-1000') return { count: 750, range: '500+', rangeLabel: '501-1000' };
    if (size === '1001-5000') return { count: 3000, range: '500+', rangeLabel: '1001-5000' };
    if (size === '5001-10000') return { count: 7500, range: '500+', rangeLabel: '5001-10000' };
    if (size === '10001+') return { count: 15000, range: '500+', rangeLabel: '10001+' };
    return null;
  };
  
  for await (const line of rl) {
    if (isFirstLine) {
      isFirstLine = false;
      console.log('📋 Lecture du fichier...');
      continue;
    }
    
    if (!line.trim()) continue;
    
    // Parser CSV
    const values = [];
    let inQuotes = false;
    let current = '';
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current);
    
    const clean = values.map(v => v.replace(/^"|"$/g, '').trim());
    
    // Index des colonnes
    const country = clean[0];         // country
    const foundedYear = clean[1];     // founded
    const companyId = clean[2];       // id
    const industry = clean[3];        // industry
    const linkedinUrl = clean[4];     // linkedin_url
    const locality = clean[5];        // locality (ville)
    const name = clean[6];            // name
    const region = clean[7];          // region (province)
    const size = clean[8];            // size (employee range)
    const website = clean[9];         // website
    
    if (!name || name === '' || country !== 'canada') {
      skipped++;
      continue;
    }
    
    // Nettoyer le nom
    let cleanName = name;
    if (cleanName.startsWith('"')) cleanName = cleanName.substring(1);
    if (cleanName.endsWith('"')) cleanName = cleanName.substring(0, cleanName.length - 1);
    
    // Capitaliser la première lettre de chaque mot
    cleanName = cleanName.split(' ').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    ).join(' ');
    
    const province = regionMap[region?.toLowerCase()] || (region?.substring(0, 2).toUpperCase()) || null;
    const city = locality && locality !== '' ? 
      locality.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : null;
    
    const employeeData = getEmployeeCount(size);
    
    const company = {
      legalName: cleanName.substring(0, 255),
      industryName: industry && industry !== '' ? industry.substring(0, 200) : null,
      city: city,
      province: province,
      website: website && website !== '' ? website : null,
      employeeCount: employeeData?.count || null,
      employeeRange: employeeData?.range || null,
      legalStatus: 'Active',
      dataCompletenessScore: 65,
      incorporationDate: foundedYear && foundedYear !== '' && !isNaN(parseInt(foundedYear)) ? 
        `${foundedYear}-01-01` : null,
    };
    
    // Ajouter LinkedIn aux réseaux sociaux
    if (linkedinUrl && linkedinUrl !== '') {
      company.socialMedia = {
        linkedin: linkedinUrl.startsWith('http') ? linkedinUrl : `https://${linkedinUrl}`,
        twitter: null,
        facebook: null
      };
      company.dataCompletenessScore += 10;
    }
    
    if (company.employeeCount) company.dataCompletenessScore += 10;
    if (company.industryName) company.dataCompletenessScore += 10;
    if (company.website) company.dataCompletenessScore += 5;
    
    // Vérifier les doublons
    const existing = await Company.findOne({
      where: { legalName: company.legalName }
    });
    
    if (existing) {
      // Mettre à jour les informations manquantes
      let updated = false;
      if (!existing.linkedinUrl && company.socialMedia?.linkedin) {
        existing.socialMedia = existing.socialMedia || {};
        existing.socialMedia.linkedin = company.socialMedia.linkedin;
        updated = true;
      }
      if (!existing.employeeCount && company.employeeCount) {
        existing.employeeCount = company.employeeCount;
        existing.employeeRange = company.employeeRange;
        updated = true;
      }
      if (updated) {
        await existing.save();
        imported++;
      } else {
        skipped++;
      }
      continue;
    }
    
    batch.push(company);
    
    if (batch.length >= BATCH_SIZE) {
      for (const comp of batch) {
        try {
          await Company.create(comp);
          imported++;
        } catch (err) {
          skipped++;
        }
      }
      console.log(`📊 Importés: ${imported} | Ignorés: ${skipped}`);
      batch = [];
    }
  }
  
  // Dernier lot
  for (const comp of batch) {
    try {
      await Company.create(comp);
      imported++;
    } catch (err) {
      skipped++;
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ IMPORT LINKEDIN');
  console.log('='.repeat(50));
  console.log(`✅ Entreprises importées/mises à jour: ${imported}`);
  console.log(`⏭️ Ignorées: ${skipped}`);
  
  const total = await Company.count();
  console.log(`📊 Total entreprises dans la base: ${total}`);
  
  await sequelize.close();
}

importLinkedinCompanies();