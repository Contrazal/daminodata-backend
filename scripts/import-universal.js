const fs = require('fs');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importUniversal() {
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL');

  const filePath = process.argv[2];
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  
  // Afficher les en-têtes pour savoir comment mapper
  console.log('\n📋 En-têtes du fichier:');
  const headers = lines[0].split(',');
  headers.forEach((h, i) => console.log(`  ${i}: ${h}`));
  
  console.log('\n🔧 Pour adapter le script, indique-moi quels sont les index des colonnes:');
  console.log('  - Nom de l\'entreprise?');
  console.log('  - Ville?');
  console.log('  - Province?');
  console.log('  - Secteur?');
  
  await sequelize.close();
}

importUniversal();