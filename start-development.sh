#!/bin/bash

echo "🚀 Démarrage de l'environnement de développement..."

# Couleurs pour les logs
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Fonction pour afficher les messages colorés
log_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

log_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

log_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

log_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Vérifier si le port 3001 est libre
if lsof -Pi :3001 -sTCP:LISTEN -t >/dev/null; then
    log_warning "Le port 3001 est déjà utilisé. Arrêt du processus..."
    kill $(lsof -Pi :3001 -sTCP:LISTEN -t)
    sleep 2
fi

# Démarrer le serveur backend en arrière-plan
log_info "Démarrage du serveur backend sur le port 3001..."
cd backend
node index.js &
BACKEND_PID=$!
cd ..

# Attendre que le serveur démarre
sleep 3

# Vérifier si le serveur backend fonctionne
if curl -s http://localhost:3001 > /dev/null; then
    log_success "Serveur backend démarré avec succès"
    
    # Démarrer ngrok
    log_info "Démarrage de ngrok..."
    ngrok http 3001 --log=stdout &
    NGROK_PID=$!
    
    # Attendre que ngrok démarre
    sleep 5
    
    # Récupérer l'URL ngrok
    NGROK_URL=$(curl -s http://localhost:4041/api/tunnels | grep -o '"public_url":"[^"]*"' | grep https | cut -d'"' -f4)
    
    if [ -n "$NGROK_URL" ]; then
        log_success "Ngrok démarré avec succès"
        log_info "URL publique: $NGROK_URL"
        log_info "Interface ngrok: http://localhost:4041"
        
        # Mettre à jour automatiquement la configuration API
        log_info "Mise à jour de la configuration API..."
        sed -i '' "s|baseURL: 'https://.*\.ngrok-free\.app/api'|baseURL: '$NGROK_URL/api'|g" mobile-app/src/config/api.js
        sed -i '' "s|API_BASE_URL = 'https://.*\.ngrok-free\.app/api'|API_BASE_URL = '$NGROK_URL/api'|g" mobile-app/src/config/api.js
        
        log_success "Configuration mise à jour avec l'URL: $NGROK_URL/api"
        
        echo ""
        log_success "🎉 Environnement de développement prêt !"
        log_info "Backend: http://localhost:3001"
        log_info "API publique: $NGROK_URL/api"
        log_info "Ngrok dashboard: http://localhost:4041"
        echo ""
        log_info "Pour arrêter l'environnement, appuyez sur Ctrl+C"
        
    else
        log_error "Impossible de récupérer l'URL ngrok"
        exit 1
    fi
    
else
    log_error "Impossible de démarrer le serveur backend"
    exit 1
fi

# Fonction de nettoyage
cleanup() {
    log_info "Arrêt de l'environnement de développement..."
    if [ ! -z "$BACKEND_PID" ]; then
        kill $BACKEND_PID 2>/dev/null
    fi
    if [ ! -z "$NGROK_PID" ]; then
        kill $NGROK_PID 2>/dev/null
    fi
    log_success "Environnement arrêté"
    exit 0
}

# Capturer Ctrl+C
trap cleanup SIGINT

# Maintenir le script en vie
while true; do
    sleep 1
done