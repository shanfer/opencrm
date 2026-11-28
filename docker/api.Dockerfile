FROM node:20-slim
RUN apt-get update && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm install
COPY apps/api apps/api
RUN cd apps/api && npx prisma generate && npm run build
ENV NODE_ENV=production
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["sh", "docker-entrypoint.sh"]
