from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from .models import User


class AccountHardeningTests(APITestCase):
    def test_self_registration_blocks_admin_role(self):
        response = self.client.post(
            reverse('register'),
            {
                'username': 'attacker',
                'email': 'attacker@example.com',
                'password': 'StrongPassword123!',
                'role': 'admin',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(User.objects.filter(username='attacker').exists())

    def test_profile_update_cannot_escalate_role_and_jwt_contains_role(self):
        self.client.post(
            reverse('register'),
            {
                'username': 'buyer_test',
                'email': 'buyer@example.com',
                'password': 'StrongPassword123!',
                'role': 'buyer',
            },
            format='json',
        )
        login_res = self.client.post(
            reverse('token_obtain_pair'),
            {'username': 'buyer_test', 'password': 'StrongPassword123!'},
            format='json',
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        access = login_res.data['access']

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        patch_res = self.client.patch(reverse('profile'), {'role': 'admin', 'bio': 'Updated'}, format='json')
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(User.objects.get(username='buyer_test').role, 'buyer')
