FROM node:22-alpine AS builder

WORKDIR /app

ARG VITE_PUBLIC_URL=https://harir.tail76d115.ts.net/
ARG VITE_SPOTIFY_CLIENT_ID=
ARG VITE_SPOTIFY_REDIRECT_URI=

ENV VITE_PUBLIC_URL=${VITE_PUBLIC_URL} \
    VITE_SPOTIFY_CLIENT_ID=${VITE_SPOTIFY_CLIENT_ID} \
    VITE_SPOTIFY_REDIRECT_URI=${VITE_SPOTIFY_REDIRECT_URI}

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
