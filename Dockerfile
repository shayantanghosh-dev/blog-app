FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY app.js ./
COPY storage ./storage
COPY lib ./lib
COPY views ./views
COPY public ./public
USER node
ENV NODE_ENV=production
EXPOSE 10000
CMD ["node","app.js"]
