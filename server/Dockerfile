# API do treinador. No Railway: RAILWAY_DOCKERFILE_PATH=server/Dockerfile.
# O contexto é a raiz do repositório porque o servidor importa módulos de js/ e vendor/.
FROM node:24-alpine

WORKDIR /app
COPY server ./server
COPY js ./js
COPY vendor ./vendor

USER node
CMD ["node", "server/index.js"]
