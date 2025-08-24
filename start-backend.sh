#!/bin/bash

echo "🚀 Démarrage du serveur backend..."

# Couleurs pour les logs
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

log_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

log_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

# Vérifier si le port 3001 est libre
if lsof -Pi :3001 -sTCP:LISTEN -t >/dev/null; then
    log_warning "Le port 3001 est déjà utilisé. Arrêt du processus..."
    kill $(lsof -Pi :3001 -sTCP:LISTEN -t)
    sleep 2
fi

# Démarrer le serveur backend
log_info "Démarrage du serveur backend sur le port 3001..."
cd backend

# Afficher la configuration
echo ""
log_success "🎯 Configuration du serveur:"
log_info "Backend local: http://localhost:3001"
log_info "API depuis téléphone: http://192.168.178.164:3001/api"
log_info "Firewall: Désactivé ✓"
echo ""

# Démarrer le serveur
log_info "Démarrage en cours..."
node index.js