FROM node:24-trixie-slim

ARG TOOLCHAIN=all
RUN set -eu; \
    packages='ca-certificates curl'; \
    case "$TOOLCHAIN" in all|re2) packages="$packages golang-go";; esac; \
    case "$TOOLCHAIN" in all|rust) packages="$packages cargo libstd-rust-dev-wasm32 lld gcc libc6-dev";; esac; \
    case "$TOOLCHAIN" in all|libc) packages="$packages emscripten make";; esac; \
    case "$TOOLCHAIN" in all|java) packages="$packages openjdk-21-jdk-headless maven";; esac; \
    case "$TOOLCHAIN" in all|dotnet) packages="$packages python3 build-essential libicu76 libssl3t64 libgssapi-krb5-2";; esac; \
    case "$TOOLCHAIN" in all|swift) packages="$packages libatomic1 libedit2 libxml2 libncurses6 libsqlite3-0 libcurl4t64 libicu76";; esac; \
    apt-get update; \
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends $packages; \
    rm -rf /var/lib/apt/lists/*

ENV DOTNET_ROOT=/opt/dotnet \
    DOTNET_CLI_TELEMETRY_OPTOUT=1 \
    PATH=/opt/dotnet:/opt/swift/usr/bin:$PATH \
    SWIFT_WASM_SDK=/opt/swift-sdk/swift-6.4.3-RELEASE_wasm.artifactbundle/swift-6.4.3-RELEASE_wasm/wasm32-unknown-wasip1 \
    CARGO_TARGET_WASM32_WASIP1_LINKER=/usr/bin/wasm-ld
RUN set -eu; if [ "$TOOLCHAIN" = all ] || [ "$TOOLCHAIN" = dotnet ]; then \
        curl -fsSL --retry 3 https://dot.net/v1/dotnet-install.sh -o /tmp/dotnet-install.sh; \
        bash /tmp/dotnet-install.sh --version 10.0.404 --install-dir "$DOTNET_ROOT"; \
        dotnet workload install wasm-tools --skip-manifest-update; \
        rm /tmp/dotnet-install.sh; \
    fi
RUN set -eu; if [ "$TOOLCHAIN" = all ] || [ "$TOOLCHAIN" = swift ]; then \
        case "$(dpkg --print-architecture)" in amd64) arch='';; arm64) arch='-aarch64';; *) exit 1;; esac; \
        url=https://download.swift.org/swift-6.4.3-release; \
        mkdir -p /opt/swift /opt/swift-sdk; \
        curl -fsSL --retry 3 "$url/ubuntu2404$arch/swift-6.4.3-RELEASE/swift-6.4.3-RELEASE-ubuntu24.04$arch.tar.gz" -o /tmp/swift.tgz; \
        tar xzf /tmp/swift.tgz -C /opt/swift --strip-components=1; rm /tmp/swift.tgz; \
        curl -fsSL --retry 3 "$url/wasm-sdk/swift-6.4.3-RELEASE/swift-6.4.3-RELEASE_wasm.artifactbundle.tar.gz" -o /tmp/sdk.tgz; \
        echo '5f24408dc9737ce4cb23b7e3ed4306cabfa02cc02f22ab260b14579b955d4b12  /tmp/sdk.tgz' | sha256sum -c -; \
        tar xzf /tmp/sdk.tgz -C /opt/swift-sdk; rm /tmp/sdk.tgz; \
    fi

WORKDIR /work
RUN chmod 1777 /work /home/node
ENV HOME=/home/node MAVEN_OPTS=-Duser.home=/home/node
