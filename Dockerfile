FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates clang curl git
WORKDIR /opt/blood
RUN set -eu; \
    case "$(uname -m)" in \
      aarch64) arch=arm64; sha=657610f36a2c0b04148a651f2f1308f58ef304e11f2991a4b7e0ad2207db1bce ;; \
      x86_64) arch=x86_64; sha=6722f48ec0407017595c0539682077132385607710f1657e3766884a6483365b ;; \
      *) exit 1 ;; \
    esac; \
    curl -fsSL --retry 3 "https://github.com/anomalyco/blood/releases/download/v0.0.28/blood-0.0.28-linux-$arch.tar.gz" -o blood.tar.gz; \
    echo "$sha  blood.tar.gz" | sha256sum -c -; \
    tar xzf blood.tar.gz
ENV PATH="/opt/blood:${PATH}"
WORKDIR /src
COPY package.blood package.lock ./
RUN blood pkg fetch
COPY *.blood ./
RUN blood check && blood test && blood build --release -o /bloodbank

FROM ubuntu:24.04
RUN install -d -m 0700 -o 10001 -g 10001 /data
COPY --from=build /bloodbank /usr/local/bin/bloodbank
USER 10001:10001
ENV BLOODBANK_BIND=0.0.0.0
# Railway starts as root to prepare its volume. Local Docker runs as 10001.
ENTRYPOINT ["sh", "-ec", "if [ \"$(id -u)\" = 0 ]; then \
    chown 10001:10001 /data; \
    chmod 0700 /data; \
    exec setpriv --reuid=10001 --regid=10001 --clear-groups /usr/local/bin/bloodbank; \
    fi; \
    exec /usr/local/bin/bloodbank"]
