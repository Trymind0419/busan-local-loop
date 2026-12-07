/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/ad_vault.json`.
 */
export type AdVault = {
  "address": "AM1eBKjrPemS5bfFmHWBaRe7NrUxZVbAQn4rfJSW4YzA",
  "metadata": {
    "name": "adVault",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "deposit",
      "discriminator": [
        242,
        35,
        198,
        137,
        82,
        225,
        242,
        182
      ],
      "accounts": [
        {
          "name": "merchant",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "merchantVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              }
            ]
          }
        },
        {
          "name": "vaultToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116,
                  95,
                  116,
                  111,
                  107,
                  101,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              }
            ]
          }
        },
        {
          "name": "merchantToken",
          "writable": true
        },
        {
          "name": "paymentMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "initConfig",
      "discriminator": [
        23,
        235,
        115,
        232,
        168,
        96,
        1,
        231
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "paymentMint"
        },
        {
          "name": "platformToken"
        },
        {
          "name": "pointReserveToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  105,
                  110,
                  116,
                  95,
                  114,
                  101,
                  115,
                  101,
                  114,
                  118,
                  101
                ]
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "adFeeBps",
          "type": "u16"
        },
        {
          "name": "creatorBps",
          "type": "u16"
        },
        {
          "name": "pointBps",
          "type": "u16"
        }
      ]
    },
    {
      "name": "pay",
      "discriminator": [
        119,
        18,
        216,
        65,
        192,
        117,
        122,
        220
      ],
      "accounts": [
        {
          "name": "tourist",
          "writable": true,
          "signer": true
        },
        {
          "name": "platformSigner",
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "merchant",
          "relations": [
            "merchantVault"
          ]
        },
        {
          "name": "merchantVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              }
            ]
          }
        },
        {
          "name": "vaultToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116,
                  95,
                  116,
                  111,
                  107,
                  101,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              }
            ]
          }
        },
        {
          "name": "touristToken",
          "writable": true
        },
        {
          "name": "merchantReceiveToken",
          "writable": true
        },
        {
          "name": "paymentMint"
        },
        {
          "name": "creatorEscrow",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "creatorEscrow.creator",
                "account": "creatorEscrow"
              }
            ]
          }
        },
        {
          "name": "creatorToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114,
                  95,
                  116,
                  111,
                  107,
                  101,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "creatorEscrow.creator",
                "account": "creatorEscrow"
              }
            ]
          }
        },
        {
          "name": "pointReserveToken",
          "writable": true
        },
        {
          "name": "platformToken",
          "writable": true
        },
        {
          "name": "touristPoints",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  105,
                  110,
                  116,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "tourist"
              }
            ]
          }
        },
        {
          "name": "visitRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  105,
                  115,
                  105,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              },
              {
                "kind": "account",
                "path": "tourist"
              }
            ]
          }
        },
        {
          "name": "orderRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  114,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "merchant"
              },
              {
                "kind": "arg",
                "path": "orderId"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "orderId",
          "type": "u64"
        },
        {
          "name": "amount",
          "type": "u64"
        },
        {
          "name": "expiresAt",
          "type": "i64"
        },
        {
          "name": "onCourse",
          "type": "bool"
        },
        {
          "name": "expectReward",
          "type": "bool"
        }
      ]
    },
    {
      "name": "registerCreator",
      "discriminator": [
        85,
        3,
        194,
        210,
        164,
        140,
        160,
        195
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "creator"
        },
        {
          "name": "creatorEscrow",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "creator"
              }
            ]
          }
        },
        {
          "name": "creatorToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  111,
                  114,
                  95,
                  116,
                  111,
                  107,
                  101,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "creator"
              }
            ]
          }
        },
        {
          "name": "paymentMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "withdraw",
      "discriminator": [
        183,
        18,
        70,
        156,
        148,
        109,
        161,
        34
      ],
      "accounts": [
        {
          "name": "merchant",
          "signer": true,
          "relations": [
            "merchantVault"
          ]
        },
        {
          "name": "merchantVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "merchantVault.merchant",
                "account": "merchantVault"
              }
            ]
          }
        },
        {
          "name": "vaultToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116,
                  95,
                  116,
                  111,
                  107,
                  101,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "merchantVault.merchant",
                "account": "merchantVault"
              }
            ]
          }
        },
        {
          "name": "merchantReceiveToken",
          "writable": true
        },
        {
          "name": "paymentMint"
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "creatorEscrow",
      "discriminator": [
        78,
        48,
        183,
        4,
        145,
        47,
        197,
        108
      ]
    },
    {
      "name": "merchantVault",
      "discriminator": [
        157,
        184,
        49,
        10,
        194,
        166,
        212,
        234
      ]
    },
    {
      "name": "orderRecord",
      "discriminator": [
        143,
        44,
        79,
        139,
        27,
        191,
        114,
        204
      ]
    },
    {
      "name": "touristPoints",
      "discriminator": [
        210,
        169,
        124,
        98,
        139,
        229,
        124,
        19
      ]
    },
    {
      "name": "visitRecord",
      "discriminator": [
        163,
        39,
        50,
        108,
        233,
        208,
        80,
        37
      ]
    }
  ],
  "events": [
    {
      "name": "deposited",
      "discriminator": [
        111,
        141,
        26,
        45,
        161,
        35,
        100,
        57
      ]
    },
    {
      "name": "paymentSettled",
      "discriminator": [
        158,
        182,
        152,
        76,
        105,
        23,
        232,
        135
      ]
    },
    {
      "name": "withdrawn",
      "discriminator": [
        20,
        89,
        223,
        198,
        194,
        124,
        219,
        13
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "invalidAmount",
      "msg": "금액이 0입니다"
    },
    {
      "code": 6001,
      "name": "orderExpired",
      "msg": "만료된 주문입니다"
    },
    {
      "code": 6002,
      "name": "insufficientVaultBalance",
      "msg": "금고 잔액이 필요 광고비보다 적습니다 — 광고 예산 부족, 보상 없음"
    },
    {
      "code": 6003,
      "name": "invalidRewardFlags",
      "msg": "보상 플래그 조합이 올바르지 않습니다"
    },
    {
      "code": 6004,
      "name": "selfPayment",
      "msg": "가게 본인 결제 또는 제작자 본인 보상 결제는 허용되지 않습니다"
    },
    {
      "code": 6005,
      "name": "invalidPlatformSigner",
      "msg": "공동 서명자가 플랫폼 운영 키가 아닙니다"
    },
    {
      "code": 6006,
      "name": "unauthorized",
      "msg": "권한이 없습니다"
    },
    {
      "code": 6007,
      "name": "insufficientWithdrawBalance",
      "msg": "금고 잔액보다 큰 인출입니다"
    },
    {
      "code": 6008,
      "name": "invalidBps",
      "msg": "비율 설정이 올바르지 않습니다"
    },
    {
      "code": 6009,
      "name": "mathOverflow",
      "msg": "산술 오버플로"
    }
  ],
  "types": [
    {
      "name": "config",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "paymentMint",
            "type": "pubkey"
          },
          {
            "name": "platformToken",
            "type": "pubkey"
          },
          {
            "name": "pointReserveToken",
            "type": "pubkey"
          },
          {
            "name": "adFeeBps",
            "type": "u16"
          },
          {
            "name": "creatorBps",
            "type": "u16"
          },
          {
            "name": "pointBps",
            "type": "u16"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "pointReserveBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "creatorEscrow",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "pendingAmount",
            "type": "u64"
          },
          {
            "name": "rewardPayments",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "tokenBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "deposited",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "vaultBalanceAfter",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "merchantVault",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "totalDeposited",
            "type": "u64"
          },
          {
            "name": "totalWithdrawn",
            "type": "u64"
          },
          {
            "name": "totalAdFee",
            "type": "u64"
          },
          {
            "name": "rewardSales",
            "type": "u64"
          },
          {
            "name": "payments",
            "type": "u64"
          },
          {
            "name": "rewardPayments",
            "type": "u64"
          },
          {
            "name": "newVisitors",
            "type": "u64"
          },
          {
            "name": "repeatPayments",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "tokenBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "orderRecord",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "orderId",
            "type": "u64"
          },
          {
            "name": "tourist",
            "type": "pubkey"
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "adFee",
            "type": "u64"
          },
          {
            "name": "creatorShare",
            "type": "u64"
          },
          {
            "name": "pointShare",
            "type": "u64"
          },
          {
            "name": "platformShare",
            "type": "u64"
          },
          {
            "name": "expiresAt",
            "type": "i64"
          },
          {
            "name": "paidAt",
            "type": "i64"
          },
          {
            "name": "visitSeq",
            "type": "u32"
          },
          {
            "name": "onCourse",
            "type": "bool"
          },
          {
            "name": "rewarded",
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "paymentSettled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "tourist",
            "type": "pubkey"
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "orderId",
            "type": "u64"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "adFee",
            "type": "u64"
          },
          {
            "name": "creatorShare",
            "type": "u64"
          },
          {
            "name": "pointShare",
            "type": "u64"
          },
          {
            "name": "platformShare",
            "type": "u64"
          },
          {
            "name": "visitSeq",
            "type": "u32"
          },
          {
            "name": "onCourse",
            "type": "bool"
          },
          {
            "name": "rewarded",
            "type": "bool"
          },
          {
            "name": "vaultBalanceAfter",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "touristPoints",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "tourist",
            "type": "pubkey"
          },
          {
            "name": "balance",
            "type": "u64"
          },
          {
            "name": "earnCount",
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "visitRecord",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "tourist",
            "type": "pubkey"
          },
          {
            "name": "paidCount",
            "type": "u32"
          },
          {
            "name": "firstPaidAt",
            "type": "i64"
          },
          {
            "name": "lastPaidAt",
            "type": "i64"
          },
          {
            "name": "lastOrderId",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "withdrawn",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "merchant",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "vaultBalanceAfter",
            "type": "u64"
          }
        ]
      }
    }
  ]
};
