export function engineAsset(path: string) {
    return new URL(import.meta.env.BASE_URL + "assets/engines/build/" + path, self.location.origin).href;
}
