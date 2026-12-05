idf_component_register(SRCS "main.c" "power.c" "ui.c" "ui_widgets.c" "network.c" "connection.c" "usb_config.c" "telemetry.c" "control.c" "button_profile.c" "catalog.c" "faces.c" "options.c" "fonts/pl_mono_12.c" "fonts/pl_mono_16.c" "fonts/pl_mono_24.c" "fonts/pl_mono_48.c" INCLUDE_DIRS "." REQUIRES nvs_flash esp_wifi esp_event esp_netif esp_http_client esp_timer json esp_driver_usb_serial_jtag esp_driver_i2c)

# The stock target never looks for a generated Workshop file. A local custom
# build must pass its separately generated data header explicitly.
if(DEFINED PROTONLINK_WORKSHOP_HEADER)
    get_filename_component(workshop_header "${PROTONLINK_WORKSHOP_HEADER}" ABSOLUTE)
    if(NOT EXISTS "${workshop_header}" OR IS_DIRECTORY "${workshop_header}")
        message(FATAL_ERROR "PROTONLINK_WORKSHOP_HEADER must name a generated Workshop data header")
    endif()
    target_sources(${COMPONENT_LIB} PRIVATE "workshop_layout.c")
    target_compile_definitions(${COMPONENT_LIB} PRIVATE "PL_WORKSHOP_HEADER=\"${workshop_header}\"")
endif()
