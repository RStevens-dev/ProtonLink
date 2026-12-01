#include "connection.h"
#include <string.h>

#ifndef PROTONLINK_DESKTOP
#include "esp_system.h"
#include "nvs.h"
#include "sdkconfig.h"
#else
static pl_connection_t desktop_config = {.ssid = "ProtonPack_Ryan", .password = "555-2368", .status_url = "http://192.168.1.2/status"};
#endif

bool pl_connection_valid(const pl_connection_t *config)
{
    if (!memchr(config->ssid, '\0', sizeof(config->ssid)) ||
        !memchr(config->password, '\0', sizeof(config->password)) ||
        !memchr(config->status_url, '\0', sizeof(config->status_url))) return false;
    if (!config->ssid[0]) return false;
    const size_t password_length = strlen(config->password);
    if (password_length && password_length < 8) return false;

    const char *url = config->status_url;
    if (strncmp(url, "http://", 7)) return false;
    const char *host = url + 7;
    const char *path = strchr(host, '/');
    if (!path || path == host || strcmp(path, "/status")) return false;
    for (const char *p = host; p < path; ++p) {
        if (!((*p >= 'a' && *p <= 'z') || (*p >= 'A' && *p <= 'Z') ||
              (*p >= '0' && *p <= '9') || strchr(".:-[]", *p))) return false;
    }
    return true;
}

void pl_connection_load(pl_connection_t *config)
{
#ifdef PROTONLINK_DESKTOP
    *config = desktop_config;
#else
    nvs_handle_t storage;
    if (nvs_open("pl_link", NVS_READONLY, &storage) == ESP_OK) {
        size_t length = sizeof(*config);
        esp_err_t result = nvs_get_blob(storage, "settings_v1", config, &length);
        nvs_close(storage);
        if (result == ESP_OK && length == sizeof(*config)) {
            /* Migrate the old factory test endpoint without discarding saved
               credentials. Other user-selected endpoints remain untouched. */
            if (memchr(config->status_url, '\0', sizeof(config->status_url)) &&
                !strcmp(config->status_url,"http://protonpack_ryan.local/status"))
                strcpy(config->status_url,"http://192.168.1.2/status");
            if (pl_connection_valid(config)) return;
        }
    }
    memset(config, 0, sizeof(*config));
    if (sizeof(CONFIG_PROTONLINK_WIFI_SSID) > sizeof(config->ssid) ||
        sizeof(CONFIG_PROTONLINK_WIFI_PASSWORD) > sizeof(config->password) ||
        sizeof(CONFIG_PROTONLINK_STATUS_URL) > sizeof(config->status_url)) return;
    strcpy(config->ssid, CONFIG_PROTONLINK_WIFI_SSID);
    strcpy(config->password, CONFIG_PROTONLINK_WIFI_PASSWORD);
    strcpy(config->status_url, CONFIG_PROTONLINK_STATUS_URL);
#endif
}

bool pl_connection_save(const pl_connection_t *config)
{
    if (!pl_connection_valid(config)) return false;
#ifdef PROTONLINK_DESKTOP
    desktop_config = *config;
    return true;
#else
    nvs_handle_t storage;
    if (nvs_open("pl_link", NVS_READWRITE, &storage) != ESP_OK) return false;
    bool saved = nvs_set_blob(storage, "settings_v1", config, sizeof(*config)) == ESP_OK &&
                 nvs_commit(storage) == ESP_OK;
    nvs_close(storage);
    return saved;
#endif
}

void pl_connection_restart(void)
{
#ifndef PROTONLINK_DESKTOP
    esp_restart();
#endif
}
