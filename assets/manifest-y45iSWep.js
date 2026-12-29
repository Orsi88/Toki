var e=`{
  "manifest_version": 3,
  "name": "Toki",
  "version": "0.2.0",
  "description": "Dados de teste em qualquer página: gere CPF, CNPJ, e-mail, pessoa coerente e mais, insira no campo e capture formulários.",
  "permissions": [
    "activeTab",
    "scripting",
    "storage"
  ],
  "background": {
    "service_worker": "background.js",
    "scripts": [
      "infer.js",
      "fill.js",
      "background.js"
    ]
  },
  "action": {
    "default_popup": "popup.html",
    "default_title": "Toki (Alt+Shift+T)",
    "default_icon": "icon.png"
  },
  "commands": {
    "_execute_action": {
      "suggested_key": {
        "default": "Alt+Shift+T"
      },
      "description": "Abrir o menu do Toki"
    }
  },
  "icons": {
    "128": "icon.png"
  },
  "browser_specific_settings": {
    "gecko": {
      "id": "toki@toki.observer",
      "strict_min_version": "140.0",
      "data_collection_permissions": {
        "required": [
          "none"
        ]
      }
    },
    "gecko_android": {
      "strict_min_version": "142.0"
    }
  }
}
`;export{e as default};